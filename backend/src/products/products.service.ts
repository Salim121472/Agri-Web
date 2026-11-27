import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hasPermission } from '../users/permissions';
import type {
  CreateProductDto,
  ListProductsQuery,
  ListPublicProductsQuery,
  UpdateProductDto,
  UpdateProductStatusDto,
} from './dto/products.dto';

/** Everything a product response needs, loaded in one query. */
const productInclude = {
  category: { include: { parent: true } },
  brand: true,
  manufacturer: true,
  images: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.ProductInclude;

type ProductRecord = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

/** Changing any of these means the label information must be checked again (same list as the frontend form). */
const LABEL_FIELDS = ['activeIngredient', 'crop', 'problem', 'description'] as const;

/**
 * Module 5 — Product Management.
 * Products are never deleted (they will have sales, purchase and stock history):
 * deactivate instead. Stock is not stored on the product; Modules 6–7 calculate it
 * from batches and the inventory ledger.
 *
 * Purchase cost is only sent to, and accepted from, roles with "products.cost".
 */
@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read (staff) ────────────────────────────────────────────────────────

  async list(query: ListProductsQuery, user: AuthUser) {
    const search = query.search;
    const products = await this.prisma.product.findMany({
      where: {
        ...(query.categoryId ? { OR: [{ categoryId: query.categoryId }, { category: { parentId: query.categoryId } }] } : {}),
        ...(query.brandId ? { brandId: query.brandId } : {}),
        ...(query.manufacturerId ? { manufacturerId: query.manufacturerId } : {}),
        ...(query.isActive !== undefined ? { status: query.isActive ? 'ACTIVE' : 'INACTIVE' } : {}),
        ...(search
          ? {
              AND: [
                {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { sku: { contains: search, mode: 'insensitive' } },
                    { barcode: { contains: search, mode: 'insensitive' } },
                    { activeIngredient: { contains: search, mode: 'insensitive' } },
                  ],
                },
              ],
            }
          : {}),
      },
      include: productInclude,
      orderBy: { name: 'asc' },
    });

    const canSeeCost = hasPermission(user.role, 'products.cost');
    return products.map((product) => this.toClient(product, canSeeCost));
  }

  async details(id: string, user: AuthUser) {
    return this.toClient(await this.findOrFail(id), hasPermission(user.role, 'products.cost'));
  }

  // ─── Create / edit ───────────────────────────────────────────────────────

  async create(dto: CreateProductDto, user: AuthUser) {
    const canSeeCost = this.assertCostAccess(dto, user);

    await this.assertSkuFree(dto.sku);
    const barcode = dto.barcode || null;
    if (barcode) await this.assertBarcodeFree(barcode);

    const categoryId = await this.validCategory(dto.categoryId, null);
    const { brandId, manufacturerId } = await this.validBrandAndManufacturer(
      dto.brandId ?? null,
      dto.manufacturerId ?? null,
      null,
    );

    // Roles without cost access save 0; an Owner, Manager or Accountant fills it in later.
    const costPrice = canSeeCost ? (dto.costPrice ?? 0) : 0;
    if (canSeeCost) this.assertPrices(dto.price, costPrice);

    const isActive = dto.isActive ?? true;
    const labelVerified = dto.labelVerified ?? false;

    const product = await this.save(() =>
      this.prisma.product.create({
        data: {
          name: dto.name,
          sku: dto.sku,
          barcode,
          categoryId,
          brandId,
          manufacturerId,
          activeIngredient: dto.activeIngredient || null,
          targetCrop: dto.crop || null,
          targetProblem: dto.problem || null,
          packSize: dto.pack,
          unit: dto.unit,
          costPrice,
          sellingPrice: dto.price,
          lowStockLevel: dto.lowStockLevel,
          description: dto.description || null,
          status: isActive ? 'ACTIVE' : 'INACTIVE',
          labelVerified,
          // The website only shows active, label-verified products.
          isPublished: isActive && labelVerified && (dto.isPublished ?? false),
          isFeatured: dto.isFeatured ?? false,
          images: dto.images ? { create: dto.images.map((url, index) => ({ url, sortOrder: index })) } : undefined,
        },
        include: productInclude,
      }),
    );

    return this.toClient(product, canSeeCost);
  }

  async update(id: string, dto: UpdateProductDto, user: AuthUser) {
    const canSeeCost = this.assertCostAccess(dto, user);
    const current = await this.findOrFail(id);

    if (dto.sku && dto.sku !== current.sku) await this.assertSkuFree(dto.sku, id);

    // barcode: undefined = keep, "" = remove, text = new barcode.
    const barcode = dto.barcode === undefined ? current.barcode : dto.barcode || null;
    if (barcode && barcode !== current.barcode) await this.assertBarcodeFree(barcode, id);

    const categoryId = dto.categoryId ? await this.validCategory(dto.categoryId, current.categoryId) : current.categoryId;

    // brandId / manufacturerId: undefined = keep, null / "" = none, uuid = new one.
    const { brandId, manufacturerId } = await this.validBrandAndManufacturer(
      dto.brandId === undefined ? current.brandId : dto.brandId,
      dto.manufacturerId === undefined ? current.manufacturerId : dto.manufacturerId,
      current,
    );

    const price = dto.price ?? Number(current.sellingPrice);
    const costPrice = canSeeCost && dto.costPrice !== undefined ? dto.costPrice : Number(current.costPrice);
    if (canSeeCost) this.assertPrices(price, costPrice);

    // Edited label information must be verified again before it can be public,
    // unless the same save ticks "label verified" again.
    const next = {
      activeIngredient: dto.activeIngredient !== undefined ? dto.activeIngredient || null : current.activeIngredient,
      crop: dto.crop !== undefined ? dto.crop || null : current.targetCrop,
      problem: dto.problem !== undefined ? dto.problem || null : current.targetProblem,
      description: dto.description !== undefined ? dto.description || null : current.description,
    };
    const previous = {
      activeIngredient: current.activeIngredient,
      crop: current.targetCrop,
      problem: current.targetProblem,
      description: current.description,
    };
    const labelChanged = LABEL_FIELDS.some((field) => next[field] !== previous[field]);
    const labelVerified = labelChanged ? dto.labelVerified === true : (dto.labelVerified ?? current.labelVerified);

    const isActive = dto.isActive ?? current.status === 'ACTIVE';
    const isPublished = isActive && labelVerified && (dto.isPublished ?? current.isPublished);

    const product = await this.save(() =>
      this.prisma.$transaction(async (tx) => {
        // Sending the images list replaces all images, in the new order.
        if (dto.images) {
          await tx.productImage.deleteMany({ where: { productId: id } });
          await tx.productImage.createMany({
            data: dto.images.map((url, index) => ({ productId: id, url, sortOrder: index })),
          });
        }

        return tx.product.update({
          where: { id },
          data: {
            name: dto.name ?? current.name,
            sku: dto.sku ?? current.sku,
            barcode,
            categoryId,
            brandId,
            manufacturerId,
            activeIngredient: next.activeIngredient,
            targetCrop: next.crop,
            targetProblem: next.problem,
            packSize: dto.pack ?? current.packSize,
            unit: dto.unit ?? current.unit,
            costPrice,
            sellingPrice: price,
            lowStockLevel: dto.lowStockLevel ?? current.lowStockLevel,
            description: next.description,
            status: isActive ? 'ACTIVE' : 'INACTIVE',
            labelVerified,
            isPublished,
            isFeatured: dto.isFeatured ?? current.isFeatured,
          },
          include: productInclude,
        });
      }),
    );

    return this.toClient(product, canSeeCost);
  }

  /** Deactivating also hides the product from the website; history is kept. */
  async setStatus(id: string, dto: UpdateProductStatusDto, user: AuthUser) {
    await this.findOrFail(id);
    const product = await this.prisma.product.update({
      where: { id },
      data: dto.isActive ? { status: 'ACTIVE' } : { status: 'INACTIVE', isPublished: false },
      include: productInclude,
    });
    return this.toClient(product, hasPermission(user.role, 'products.cost'));
  }

  // ─── Public website ──────────────────────────────────────────────────────

  /**
   * Products customers may see: active, published and label-verified, in an active
   * category (and, for a subcategory, an active parent).
   */
  async listPublic(query: ListPublicProductsQuery) {
    const products = await this.prisma.product.findMany({
      where: {
        AND: [
          this.publicWhere(),
          ...(query.categoryId ? [{ OR: [{ categoryId: query.categoryId }, { category: { parentId: query.categoryId } }] }] : []),
          ...(query.brandId ? [{ brandId: query.brandId }] : []),
          ...(query.manufacturerId ? [{ manufacturerId: query.manufacturerId }] : []),
          ...(query.featured ? [{ isFeatured: true }] : []),
        ],
      },
      include: productInclude,
      orderBy: { name: 'asc' },
    });
    return products.map((product) => this.toPublic(product));
  }

  async publicDetails(id: string) {
    const product = await this.prisma.product.findFirst({
      where: { AND: [{ id }, this.publicWhere()] },
      include: productInclude,
    });
    if (!product) throw new NotFoundException('Product not found.');
    return this.toPublic(product);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The shape the frontend uses (Product in data/products/products.ts), plus ids and images. */
  private toClient(product: ProductRecord, canSeeCost: boolean) {
    return {
      id: product.id,
      sku: product.sku,
      barcode: product.barcode ?? '',
      name: product.name,
      categoryId: product.categoryId,
      category: product.category.name,
      brandId: product.brandId,
      brand: product.brand?.name ?? '',
      manufacturerId: product.manufacturerId,
      manufacturer: product.manufacturer?.name ?? '',
      activeIngredient: product.activeIngredient ?? '',
      crop: product.targetCrop ?? '',
      problem: product.targetProblem ?? '',
      pack: product.packSize,
      unit: product.unit,
      // Not sent at all to roles without cost access (e.g. Cashier, Inventory Staff).
      ...(canSeeCost ? { costPrice: Number(product.costPrice) } : {}),
      price: Number(product.sellingPrice),
      lowStockLevel: product.lowStockLevel,
      // Sellable stock is calculated from batches once Modules 6–7 are built.
      stock: 0,
      isActive: product.status === 'ACTIVE',
      isPublished: product.isPublished,
      labelVerified: product.labelVerified,
      isFeatured: product.isFeatured,
      description: product.description ?? '',
      imageUrl: product.images[0]?.url ?? '',
      images: product.images.map((image) => image.url),
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    };
  }

  /** Website shape: no cost price, barcode, low-stock level or label status. Inactive brand / manufacturer names are hidden. */
  private toPublic(product: ProductRecord) {
    return {
      id: product.id,
      sku: product.sku,
      name: product.name,
      categoryId: product.categoryId,
      category: product.category.name,
      categorySlug: product.category.slug,
      brandId: product.brand?.status === 'ACTIVE' ? product.brandId : null,
      brand: product.brand?.status === 'ACTIVE' ? product.brand.name : '',
      manufacturerId: product.manufacturer?.status === 'ACTIVE' ? product.manufacturerId : null,
      manufacturer: product.manufacturer?.status === 'ACTIVE' ? product.manufacturer.name : '',
      activeIngredient: product.activeIngredient ?? '',
      crop: product.targetCrop ?? '',
      problem: product.targetProblem ?? '',
      pack: product.packSize,
      unit: product.unit,
      price: Number(product.sellingPrice),
      isFeatured: product.isFeatured,
      description: product.description ?? '',
      imageUrl: product.images[0]?.url ?? '',
      images: product.images.map((image) => image.url),
      createdAt: product.createdAt.toISOString(),
    };
  }

  private publicWhere(): Prisma.ProductWhereInput {
    return {
      status: 'ACTIVE',
      isPublished: true,
      labelVerified: true,
      category: {
        status: 'ACTIVE',
        OR: [{ parentId: null }, { parent: { status: 'ACTIVE' } }],
      },
    };
  }

  private async findOrFail(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id }, include: productInclude });
    if (!product) throw new NotFoundException('Product not found.');
    return product;
  }

  /** Purchase cost may only be sent by roles with "products.cost". Returns whether the user has it. */
  private assertCostAccess(dto: { costPrice?: number }, user: AuthUser) {
    const canSeeCost = hasPermission(user.role, 'products.cost');
    if (!canSeeCost && dto.costPrice !== undefined) {
      throw new ForbiddenException('You do not have permission to change purchase cost prices.');
    }
    return canSeeCost;
  }

  private assertPrices(price: number, costPrice: number) {
    if (price < costPrice) {
      throw new BadRequestException('Selling price is lower than purchase price. Please check the prices.');
    }
  }

  /**
   * The category must exist and be active. A product may keep a category that was
   * deactivated later (current category), but cannot be moved to an inactive one.
   */
  private async validCategory(categoryId: string, currentId: string | null) {
    const category = await this.prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new BadRequestException('The selected category does not exist.');
    if (category.status !== 'ACTIVE' && category.id !== currentId) {
      throw new BadRequestException('This category is inactive. Activate it first or choose another one.');
    }
    return category.id;
  }

  /**
   * Brand and manufacturer must exist and be active (the current ones may stay even if
   * deactivated later). When the brand has a manufacturer, the product uses that one:
   * it is filled in automatically, and a different one is refused.
   */
  private async validBrandAndManufacturer(
    brandId: string | null,
    manufacturerId: string | null,
    current: { brandId: string | null; manufacturerId: string | null } | null,
  ) {
    const brand = brandId
      ? await this.prisma.brand.findUnique({ where: { id: brandId }, include: { manufacturer: true } })
      : null;
    if (brandId && !brand) throw new BadRequestException('The selected brand does not exist.');
    if (brand && brand.status !== 'ACTIVE' && brand.id !== current?.brandId) {
      throw new BadRequestException('This brand is inactive. Activate it first or choose another one.');
    }

    if (brand?.manufacturer) {
      if (manufacturerId && manufacturerId !== brand.manufacturerId) {
        throw new BadRequestException(`${brand.name} is made by ${brand.manufacturer.name}. Please keep that manufacturer.`);
      }
      manufacturerId = brand.manufacturer.id;
    }

    if (manufacturerId && manufacturerId !== brand?.manufacturerId) {
      const manufacturer = await this.prisma.manufacturer.findUnique({ where: { id: manufacturerId } });
      if (!manufacturer) throw new BadRequestException('The selected manufacturer does not exist.');
      if (manufacturer.status !== 'ACTIVE' && manufacturer.id !== current?.manufacturerId) {
        throw new BadRequestException('This manufacturer is inactive. Activate it first or choose another one.');
      }
    }

    return { brandId: brand?.id ?? null, manufacturerId };
  }

  private async assertSkuFree(sku: string, exceptId?: string) {
    const existing = await this.prisma.product.findFirst({
      where: { sku: { equals: sku, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    });
    if (existing) throw new ConflictException('Another product already uses this SKU.');
  }

  private async assertBarcodeFree(barcode: string, exceptId?: string) {
    const existing = await this.prisma.product.findFirst({
      where: { barcode, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    });
    if (existing) throw new ConflictException('Another product already uses this barcode.');
  }

  /** Two saves at the same moment with the same SKU or barcode: the database refuses the second one. */
  private async save<T>(write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const target = String((error.meta as { target?: unknown } | undefined)?.target ?? '');
        throw new ConflictException(
          target.includes('barcode') ? 'Another product already uses this barcode.' : 'Another product already uses this SKU.',
        );
      }
      throw error;
    }
  }
}