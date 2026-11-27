import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { Prisma, type Category } from '../generated/prisma/client';
import type { CategoryStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CategoryStatusLabel,
  CreateCategoryDto,
  UpdateCategoryDto,
  UpdateCategoryStatusDto,
} from './dto/categories.dto';

const toStatus = (label: CategoryStatusLabel): CategoryStatus => (label === 'Active' ? 'ACTIVE' : 'INACTIVE');

/** "Plant Growth Regulators" → "plant-growth-regulators" (same rule as the frontend). */
const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const bySortOrder = (a: Category, b: Category) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/**
 * Module 3 — Product Categories.
 * Two levels only (category → subcategory). Categories are never deleted, only deactivated,
 * so products that use them (Module 5) always keep their history.
 */
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Staff: every category, each top-level category followed by its subcategories. */
  async list() {
    const all = await this.prisma.category.findMany();
    return this.inTreeOrder(all).map((category) => this.toClient(category));
  }

  async details(id: string) {
    return this.toClient(await this.findOrFail(id));
  }

  /**
   * Public website: only categories customers may see — the category is active
   * and, for a subcategory, its parent is active too.
   */
  async listPublic() {
    const all = await this.prisma.category.findMany();
    const activeIds = new Set(all.filter((item) => item.status === 'ACTIVE').map((item) => item.id));

    return this.inTreeOrder(all)
      .filter((item) => item.status === 'ACTIVE' && (!item.parentId || activeIds.has(item.parentId)))
      .map(({ id, name, slug, group, parentId, sortOrder, image }) => ({
        id,
        name,
        slug,
        group,
        parentId,
        sortOrder,
        image: image ?? '',
      }));
  }

  // ─── Create / edit ───────────────────────────────────────────────────────

  async create(dto: CreateCategoryDto) {
    const parent = await this.validParent(null, dto.parentId ?? null);
    // A subcategory always uses its parent's group.
    const group = parent ? parent.group : dto.group;
    if (!group) throw new BadRequestException('Category group is required.');

    const slug = this.validSlug(dto.slug || dto.name);
    await this.assertNameFree(dto.name);
    await this.assertSlugFree(slug);

    // New categories go to the end of their level unless a sort order is given.
    const sortOrder = dto.sortOrder ?? (await this.nextSortOrder(parent?.id ?? null));

    const category = await this.save(() =>
      this.prisma.category.create({
        data: {
          name: dto.name,
          slug,
          group,
          parentId: parent?.id ?? null,
          sortOrder,
          image: dto.image || null,
          status: dto.status ? toStatus(dto.status) : 'ACTIVE',
        },
      }),
    );

    return this.toClient(category);
  }

  async update(id: string, dto: UpdateCategoryDto) {
    const current = await this.findOrFail(id);

    // parentId: undefined = keep, null / "" = make top-level, uuid = move under that parent.
    const parentId = dto.parentId === undefined ? current.parentId : dto.parentId;
    const parent = await this.validParent(id, parentId);

    const name = dto.name ?? current.name;
    const group = parent ? parent.group : (dto.group ?? current.group);
    if (!group) throw new BadRequestException('Category group is required.');

    const slug = dto.slug !== undefined ? this.validSlug(dto.slug || name) : current.slug;
    if (name.toLowerCase() !== current.name.toLowerCase()) await this.assertNameFree(name, id);
    if (slug !== current.slug) await this.assertSlugFree(slug, id);

    const category = await this.save(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.category.update({
          where: { id },
          data: {
            name,
            slug,
            group,
            parentId: parent?.id ?? null,
            sortOrder: dto.sortOrder ?? current.sortOrder,
            image: dto.image !== undefined ? dto.image || null : current.image,
            status: dto.status ? toStatus(dto.status) : current.status,
          },
        });

        // Subcategories follow their parent's group.
        if (group !== current.group) {
          await tx.category.updateMany({ where: { parentId: id }, data: { group } });
        }
        return updated;
      }),
    );

    return this.toClient(category);
  }

  /**
   * Activate / deactivate. A deactivated top-level category also hides its
   * subcategories on the website (see listPublic); their own status is kept.
   */
  async setStatus(id: string, dto: UpdateCategoryStatusDto) {
    await this.findOrFail(id);
    const category = await this.prisma.category.update({
      where: { id },
      data: { status: toStatus(dto.status) },
    });
    return this.toClient(category);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The shape the frontend uses (Category in data/categories/categories.ts). */
  private toClient(category: Category) {
    return {
      id: category.id,
      name: category.name,
      group: category.group,
      status: category.status === 'ACTIVE' ? 'Active' : 'Inactive',
      parentId: category.parentId,
      slug: category.slug,
      sortOrder: category.sortOrder,
      image: category.image ?? '',
      createdAt: category.createdAt.toISOString(),
      updatedAt: category.updatedAt.toISOString(),
    };
  }

  /** Top-level categories in sort order, each followed by its subcategories. */
  private inTreeOrder(all: Category[]) {
    return all
      .filter((item) => !item.parentId)
      .sort(bySortOrder)
      .flatMap((parent) => [parent, ...all.filter((item) => item.parentId === parent.id).sort(bySortOrder)]);
  }

  private async findOrFail(id: string) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('Category not found.');
    return category;
  }

  /**
   * Parent rules (two levels only): the parent must exist, must not be the category
   * itself, must be a top-level category, and a category that already has
   * subcategories cannot become a subcategory.
   */
  private async validParent(categoryId: string | null, parentId: string | null) {
    if (!parentId) return null;

    const parent = await this.prisma.category.findUnique({ where: { id: parentId } });
    if (!parent) throw new BadRequestException('The selected parent category does not exist.');
    if (parent.id === categoryId) throw new BadRequestException('A category cannot be its own parent.');
    if (parent.parentId) throw new BadRequestException('A subcategory cannot have its own subcategories.');

    if (categoryId && (await this.prisma.category.count({ where: { parentId: categoryId } })) > 0) {
      throw new BadRequestException('This category has subcategories, so it cannot become a subcategory.');
    }
    return parent;
  }

  private validSlug(value: string) {
    const slug = slugify(value);
    if (!slug) throw new BadRequestException('Enter a slug with letters or numbers.');
    return slug;
  }

  private async assertNameFree(name: string, exceptId?: string) {
    const existing = await this.prisma.category.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    });
    if (existing) throw new ConflictException('Another category already uses this name.');
  }

  private async assertSlugFree(slug: string, exceptId?: string) {
    const existing = await this.prisma.category.findFirst({
      where: { slug, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    });
    if (existing) throw new ConflictException('Another category already uses this slug.');
  }

  private async nextSortOrder(parentId: string | null) {
    const last = await this.prisma.category.aggregate({ where: { parentId }, _max: { sortOrder: true } });
    return (last._max.sortOrder ?? 0) + 1;
  }

  /** Two saves at the same moment with the same name or slug: the database refuses the second one. */
  private async save<T>(write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Another category already uses this name or slug.');
      }
      throw error;
    }
  }
}