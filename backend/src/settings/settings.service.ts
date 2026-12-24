import { Injectable, Logger } from '@nestjs/common';

import type { AuditChange } from '../audit-logs/audit-rules';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { AuthUser, RequestMeta } from '../common/auth-user';
import type { PublicStockDisplay as PublicStockDisplayDb } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import type { PublicStockDisplay } from '../storefront/public-stock';
import type { UpdateSettingsDto } from './dto/settings.dto';
import { upcomingInvoiceNumber } from './invoice-number';

const SETTINGS_ID = 1;
/** Only used if the row is missing. The Owner's signup normally creates it with the real name. */
const DEFAULT_SHOP_NAME = 'Agribusiness';

const DISPLAY_TO_DB: Record<PublicStockDisplay, PublicStockDisplayDb> = {
  status: 'STATUS',
  approximate: 'APPROXIMATE',
  exact: 'EXACT',
};
const DISPLAY_LABELS: Record<PublicStockDisplayDb, PublicStockDisplay> = {
  STATUS: 'status',
  APPROXIMATE: 'approximate',
  EXACT: 'exact',
};

type Settings = Awaited<ReturnType<SettingsService['get']>>;

/** Names people read in the audit log. Every setting has one, so no change is left out. */
const FIELD_LABELS: Record<keyof Settings, string> = {
  shopName: 'Shop name',
  tagline: 'Tagline',
  logoUrl: 'Logo',
  heroImageUrl: 'Homepage picture',
  address: 'Address',
  phone: 'Phone',
  whatsapp: 'WhatsApp',
  email: 'Email',
  website: 'Website',
  facebookUrl: 'Facebook',
  businessHours: 'Business hours',
  currency: 'Currency',
  invoicePrefix: 'Invoice prefix',
  nextInvoiceNumber: 'Next invoice number',
  receiptFooter: 'Receipt footer',
  defaultTaxRate: 'Tax rate',
  defaultLowStock: 'Default low stock',
  expiryAlertDays: 'Expiry alert windows',
  publicStockDisplay: 'Public stock display',
  defaultDeliveryFee: 'Delivery fee',
};

/**
 * Module 24 — Settings & Business Profile.
 *
 * - One saved row for the whole shop, so every device and every customer sees the same settings.
 * - Only the Owner changes it ("settings.manage"). Every change is written to the audit log
 *   (Module 19) with old and new values.
 * - Staff can read all settings (receipts, product form, orders). Website visitors get only
 *   what the public website shows.
 */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** All settings, in the shape the frontend uses (BusinessSettings in data/settings/businessSettings.ts). */
  async get() {
    const row = await this.row();
    return {
      shopName: row.shopName,
      tagline: row.tagline,
      logoUrl: row.logoUrl,
      heroImageUrl: row.heroImageUrl,
      address: row.address,
      phone: row.phone,
      whatsapp: row.whatsapp,
      email: row.email,
      website: row.website,
      facebookUrl: row.facebookUrl,
      businessHours: row.businessHours,
      currency: row.currency,
      invoicePrefix: row.invoicePrefix,
      /** The number the next sale really gets, so it goes up by itself after each sale. */
      nextInvoiceNumber: await upcomingInvoiceNumber(this.prisma, row.nextInvoiceNumber),
      receiptFooter: row.receiptFooter,
      defaultTaxRate: Number(row.defaultTaxRate),
      defaultLowStock: row.defaultLowStock,
      expiryAlertDays: row.expiryAlertDays,
      publicStockDisplay: DISPLAY_LABELS[row.publicStockDisplay],
      defaultDeliveryFee: Number(row.defaultDeliveryFee),
    };
  }

  /** What the public website shows. Invoice numbers, tax and stock rules are never sent. */
  async getPublic() {
    const row = await this.row();
    return {
      shopName: row.shopName,
      tagline: row.tagline,
      logoUrl: row.logoUrl,
      heroImageUrl: row.heroImageUrl,
      address: row.address,
      phone: row.phone,
      whatsapp: row.whatsapp,
      email: row.email,
      website: row.website,
      facebookUrl: row.facebookUrl,
      businessHours: row.businessHours,
      currency: row.currency,
      publicStockDisplay: DISPLAY_LABELS[row.publicStockDisplay],
      defaultDeliveryFee: Number(row.defaultDeliveryFee),
    };
  }

  /** Used by the public website (Module 20). */
  async publicStockDisplay() {
    return DISPLAY_LABELS[(await this.row()).publicStockDisplay];
  }

  // ─── Change ──────────────────────────────────────────────────────────────

  /** Saves the fields that were sent and answers with all settings. */
  async update(dto: UpdateSettingsDto, user: AuthUser, meta: RequestMeta) {
    const before = await this.get();

    const { publicStockDisplay, expiryAlertDays, ...fields } = dto;
    await this.prisma.businessSetting.update({
      where: { id: SETTINGS_ID },
      data: {
        ...fields,
        ...(publicStockDisplay ? { publicStockDisplay: DISPLAY_TO_DB[publicStockDisplay] } : {}),
        ...(expiryAlertDays ? { expiryAlertDays: [...expiryAlertDays].sort((a, b) => a - b) } : {}),
      },
    });

    const after = await this.get();
    await this.audit(before, after, user, meta);
    return after;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The single settings row. Created with the defaults if it does not exist yet. */
  private async row() {
    const row = await this.prisma.businessSetting.findUnique({ where: { id: SETTINGS_ID } });
    return (
      row ??
      this.prisma.businessSetting.upsert({
        where: { id: SETTINGS_ID },
        create: { id: SETTINGS_ID, shopName: DEFAULT_SHOP_NAME },
        update: {},
      })
    );
  }

  /** Writes only the settings that really changed. The settings are already saved, so a problem here shows no error. */
  private async audit(before: Settings, after: Settings, user: AuthUser, meta: RequestMeta) {
    const text = (value: Settings[keyof Settings]) => (Array.isArray(value) ? value.join(', ') : value);
    const changes: AuditChange[] = (Object.keys(FIELD_LABELS) as (keyof Settings)[])
      .map((key) => ({ field: FIELD_LABELS[key], from: text(before[key]), to: text(after[key]) }))
      .filter(({ from, to }) => from !== to);
    if (changes.length === 0) return;

    const show = (value: AuditChange['from']) => (value === '' ? 'empty' : String(value));
    try {
      await this.auditLogs.record({
        event: 'Business settings changed',
        entity: 'Settings',
        entityId: String(SETTINGS_ID),
        details: changes.map(({ field, from, to }) => `${field}: ${show(from)} → ${show(to)}`).join(', '),
        changes,
        user,
        ipAddress: meta.ipAddress ?? undefined,
      });
    } catch (error) {
      this.logger.error('Could not save the audit entry of the settings change', error as Error);
    }
  }
}