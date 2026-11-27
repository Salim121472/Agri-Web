import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { Prisma, type Brand, type Manufacturer } from '../generated/prisma/client';
import type { RecordStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateBrandDto,
  CreateManufacturerDto,
  ListBrandsQuery,
  ListManufacturersQuery,
  RecordStatusLabel,
  UpdateBrandDto,
  UpdateManufacturerDto,
  UpdateRecordStatusDto,
} from './dto/brands.dto';

const toStatus = (label: RecordStatusLabel): RecordStatus => (label === 'Active' ? 'ACTIVE' : 'INACTIVE');
const toLabel = (status: RecordStatus) => (status === 'ACTIVE' ? 'Active' : 'Inactive');

type ManufacturerWithBrands = Manufacturer & { _count: { brands: number } };

/**
 * Module 4 — Brands & Manufacturers.
 * Two separate records, because one manufacturer can own several brands.
 * Nothing is deleted: inactive records stay on existing products (Module 5)
 * but cannot be chosen for new ones.
 */
@Injectable()
export class BrandsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Manufacturers ───────────────────────────────────────────────────────

  async listManufacturers(query: ListManufacturersQuery) {
    const manufacturers = await this.prisma.manufacturer.findMany({
      where: query.status ? { status: toStatus(query.status) } : {},
      include: { _count: { select: { brands: true } } },
      orderBy: { name: 'asc' },
    });
    return manufacturers.map((item) => this.toManufacturer(item));
  }

  /** Profile + the brands this manufacturer owns. */
  async manufacturerDetails(id: string) {
    const manufacturer = await this.prisma.manufacturer.findUnique({
      where: { id },
      include: { _count: { select: { brands: true } }, brands: { orderBy: { name: 'asc' } } },
    });
    if (!manufacturer) throw new NotFoundException('Manufacturer not found.');

    return {
      ...this.toManufacturer(manufacturer),
      brands: manufacturer.brands.map((brand) => this.toBrand(brand)),
    };
  }

  async createManufacturer(dto: CreateManufacturerDto) {
    await this.assertManufacturerNameFree(dto.name);

    const manufacturer = await this.save(
      () =>
        this.prisma.manufacturer.create({
          data: {
            name: dto.name,
            country: dto.country,
            phone: dto.phone || null,
            email: dto.email || null,
            status: dto.status ? toStatus(dto.status) : 'ACTIVE',
          },
          include: { _count: { select: { brands: true } } },
        }),
      'manufacturer',
    );
    return this.toManufacturer(manufacturer);
  }

  async updateManufacturer(id: string, dto: UpdateManufacturerDto) {
    const current = await this.findManufacturer(id);
    if (dto.name && dto.name.toLowerCase() !== current.name.toLowerCase()) {
      await this.assertManufacturerNameFree(dto.name, id);
    }

    const manufacturer = await this.save(
      () =>
        this.prisma.manufacturer.update({
          where: { id },
          data: {
            name: dto.name ?? current.name,
            country: dto.country ?? current.country,
            phone: dto.phone !== undefined ? dto.phone || null : current.phone,
            email: dto.email !== undefined ? dto.email || null : current.email,
            status: dto.status ? toStatus(dto.status) : current.status,
          },
          include: { _count: { select: { brands: true } } },
        }),
      'manufacturer',
    );
    return this.toManufacturer(manufacturer);
  }

  async setManufacturerStatus(id: string, dto: UpdateRecordStatusDto) {
    await this.findManufacturer(id);
    const manufacturer = await this.prisma.manufacturer.update({
      where: { id },
      data: { status: toStatus(dto.status) },
      include: { _count: { select: { brands: true } } },
    });
    return this.toManufacturer(manufacturer);
  }

  // ─── Brands ──────────────────────────────────────────────────────────────

  /** Optional filters: one manufacturer's brands, and/or only active / inactive ones. */
  async listBrands(query: ListBrandsQuery) {
    const brands = await this.prisma.brand.findMany({
      where: {
        ...(query.manufacturerId ? { manufacturerId: query.manufacturerId } : {}),
        ...(query.status ? { status: toStatus(query.status) } : {}),
      },
      include: { manufacturer: true },
      orderBy: { name: 'asc' },
    });
    return brands.map((brand) => this.toBrand(brand));
  }

  async brandDetails(id: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id }, include: { manufacturer: true } });
    if (!brand) throw new NotFoundException('Brand not found.');
    return this.toBrand(brand);
  }

  async createBrand(dto: CreateBrandDto) {
    await this.assertBrandNameFree(dto.name);
    const manufacturerId = await this.validOwner(dto.manufacturerId ?? null, null);

    const brand = await this.save(
      () =>
        this.prisma.brand.create({
          data: {
            name: dto.name,
            manufacturerId,
            status: dto.status ? toStatus(dto.status) : 'ACTIVE',
          },
          include: { manufacturer: true },
        }),
      'brand',
    );
    return this.toBrand(brand);
  }

  async updateBrand(id: string, dto: UpdateBrandDto) {
    const current = await this.findBrand(id);
    if (dto.name && dto.name.toLowerCase() !== current.name.toLowerCase()) {
      await this.assertBrandNameFree(dto.name, id);
    }

    // manufacturerId: undefined = keep, null / "" = no manufacturer, uuid = new owner.
    const manufacturerId =
      dto.manufacturerId === undefined
        ? current.manufacturerId
        : await this.validOwner(dto.manufacturerId, current.manufacturerId);

    const brand = await this.save(
      () =>
        this.prisma.$transaction(async (tx) => {
          // Module 5: a brand's products always use the brand owner, so they move with it.
          if (manufacturerId && manufacturerId !== current.manufacturerId) {
            await tx.product.updateMany({ where: { brandId: id }, data: { manufacturerId } });
          }

          return tx.brand.update({
            where: { id },
            data: {
              name: dto.name ?? current.name,
              manufacturerId,
              status: dto.status ? toStatus(dto.status) : current.status,
            },
            include: { manufacturer: true },
          });
        }),
      'brand',
    );
    return this.toBrand(brand);
  }

  async setBrandStatus(id: string, dto: UpdateRecordStatusDto) {
    await this.findBrand(id);
    const brand = await this.prisma.brand.update({
      where: { id },
      data: { status: toStatus(dto.status) },
      include: { manufacturer: true },
    });
    return this.toBrand(brand);
  }

  // ─── Public website ──────────────────────────────────────────────────────

  /** "Trusted brands" on the website: active brands only. */
  async listPublicBrands() {
    const brands = await this.prisma.brand.findMany({
      where: { status: 'ACTIVE' },
      include: { manufacturer: true },
      orderBy: { name: 'asc' },
    });
    return brands.map(({ id, name, manufacturerId, manufacturer }) => ({
      id,
      name,
      manufacturerId,
      // An inactive manufacturer's name is not shown publicly.
      manufacturerName: manufacturer?.status === 'ACTIVE' ? manufacturer.name : '',
    }));
  }

  /** Manufacturer filter on the website: active manufacturers only. */
  async listPublicManufacturers() {
    const manufacturers = await this.prisma.manufacturer.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { name: 'asc' },
    });
    return manufacturers.map(({ id, name, country }) => ({ id, name, country }));
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The shape the frontend uses (Manufacturer in data/brands/brands.ts). */
  private toManufacturer(manufacturer: ManufacturerWithBrands) {
    return {
      id: manufacturer.id,
      name: manufacturer.name,
      country: manufacturer.country,
      phone: manufacturer.phone ?? '',
      email: manufacturer.email ?? '',
      status: toLabel(manufacturer.status),
      brandCount: manufacturer._count.brands,
      createdAt: manufacturer.createdAt.toISOString(),
      updatedAt: manufacturer.updatedAt.toISOString(),
    };
  }

  /** The shape the frontend uses (Brand in data/brands/brands.ts), plus the owner's name. */
  private toBrand(brand: Brand & { manufacturer?: Manufacturer | null }) {
    return {
      id: brand.id,
      name: brand.name,
      manufacturerId: brand.manufacturerId,
      manufacturerName: brand.manufacturer?.name ?? '',
      status: toLabel(brand.status),
      createdAt: brand.createdAt.toISOString(),
      updatedAt: brand.updatedAt.toISOString(),
    };
  }

  private async findManufacturer(id: string) {
    const manufacturer = await this.prisma.manufacturer.findUnique({ where: { id } });
    if (!manufacturer) throw new NotFoundException('Manufacturer not found.');
    return manufacturer;
  }

  private async findBrand(id: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id } });
    if (!brand) throw new NotFoundException('Brand not found.');
    return brand;
  }

  /**
   * The owner must exist and be active. A brand may keep an owner that was
   * deactivated later (current owner), but cannot be moved to an inactive one.
   */
  private async validOwner(manufacturerId: string | null, currentOwnerId: string | null) {
    if (!manufacturerId) return null;

    const manufacturer = await this.prisma.manufacturer.findUnique({ where: { id: manufacturerId } });
    if (!manufacturer) throw new BadRequestException('The selected manufacturer does not exist.');
    if (manufacturer.status !== 'ACTIVE' && manufacturer.id !== currentOwnerId) {
      throw new BadRequestException('This manufacturer is inactive. Activate it first or choose another one.');
    }
    return manufacturer.id;
  }

  private async assertManufacturerNameFree(name: string, exceptId?: string) {
    const existing = await this.prisma.manufacturer.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    });
    if (existing) throw new ConflictException('This manufacturer already exists.');
  }

  private async assertBrandNameFree(name: string, exceptId?: string) {
    const existing = await this.prisma.brand.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    });
    if (existing) throw new ConflictException('This brand already exists.');
  }

  /** Two saves at the same moment with the same name: the database refuses the second one. */
  private async save<T>(write: () => Promise<T>, record: 'brand' | 'manufacturer') {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`This ${record} already exists.`);
      }
      throw error;
    }
  }
}