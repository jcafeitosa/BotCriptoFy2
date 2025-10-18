/**
 * Invoice Service
 * Manages subscription invoices (synced from Stripe via Better-Auth)
 */

import { db } from '@/db';
import { eq, desc, and, gte, lte, or } from 'drizzle-orm';
import { subscriptionInvoices } from '../schema/subscription-history.schema';
import type {
  SubscriptionInvoice,
  NewSubscriptionInvoice,
  InvoiceListResponse,
  InvoiceQueryFilter,
} from '../types';
import { NotFoundError } from '@/utils/errors';
import logger from '@/utils/logger';

export class InvoiceService {
  // ============================================
  // INVOICE CRUD
  // ============================================

  /**
   * Get all invoices for a tenant
   */
  async getTenantInvoices(
    tenantId: string,
    filters?: InvoiceQueryFilter
  ): Promise<InvoiceListResponse> {
    try {
      const { status, startDate, endDate, page = 1, pageSize = 20 } = filters || {};

      // Build query conditions
      const conditions = [eq(subscriptionInvoices.tenantId, tenantId)];

      if (status) {
        conditions.push(eq(subscriptionInvoices.status, status));
      }

      if (startDate) {
        conditions.push(gte(subscriptionInvoices.createdAt, startDate));
      }

      if (endDate) {
        conditions.push(lte(subscriptionInvoices.createdAt, endDate));
      }

      // Get invoices with pagination
      const offset = (page - 1) * pageSize;
      const invoices = await db
        .select()
        .from(subscriptionInvoices)
        .where(and(...conditions))
        .orderBy(desc(subscriptionInvoices.createdAt))
        .limit(pageSize)
        .offset(offset);

      // Map to response format
      const mappedInvoices = invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber || inv.stripeInvoiceId,
        status: inv.status,
        total: inv.total,
        currency: inv.currency,
        dueDate: inv.dueDate || inv.periodEnd,
        paidAt: inv.paidAt || undefined,
        invoicePdfUrl: inv.invoicePdfUrl || undefined,
        hostedInvoiceUrl: inv.hostedInvoiceUrl || undefined,
      }));

      logger.info(`Retrieved ${invoices.length} invoices for tenant`, {
        tenantId,
        page,
        pageSize,
        filters,
      });

      return {
        invoices: mappedInvoices,
        total: invoices.length,
        page,
        pageSize,
      };
    } catch (error) {
      logger.error('Error getting tenant invoices:', error);
      throw error;
    }
  }

  /**
   * Get invoice by ID
   */
  async getInvoiceById(invoiceId: string): Promise<SubscriptionInvoice> {
    try {
      const [invoice] = await db
        .select()
        .from(subscriptionInvoices)
        .where(eq(subscriptionInvoices.id, invoiceId))
        .limit(1);

      if (!invoice) {
        throw new NotFoundError(`Invoice not found: ${invoiceId}`);
      }

      return invoice;
    } catch (error) {
      logger.error('Error getting invoice by ID:', error);
      throw error;
    }
  }

  /**
   * Get invoice by Stripe invoice ID
   */
  async getInvoiceByStripeId(stripeInvoiceId: string): Promise<SubscriptionInvoice | null> {
    try {
      const [invoice] = await db
        .select()
        .from(subscriptionInvoices)
        .where(eq(subscriptionInvoices.stripeInvoiceId, stripeInvoiceId))
        .limit(1);

      return invoice || null;
    } catch (error) {
      logger.error('Error getting invoice by Stripe ID:', error);
      throw error;
    }
  }

  /**
   * Create or update invoice (from Stripe webhook)
   */
  async upsertInvoice(data: NewSubscriptionInvoice): Promise<SubscriptionInvoice> {
    try {
      // Check if invoice already exists
      const existing = await this.getInvoiceByStripeId(data.stripeInvoiceId);

      if (existing) {
        // Update existing invoice
        const [updated] = await db
          .update(subscriptionInvoices)
          .set({
            ...data,
            updatedAt: new Date(),
          })
          .where(eq(subscriptionInvoices.id, existing.id))
          .returning();

        logger.info('Invoice updated', {
          invoiceId: updated.id,
          stripeInvoiceId: data.stripeInvoiceId,
        });

        return updated;
      } else {
        // Create new invoice
        const [created] = await db.insert(subscriptionInvoices).values(data).returning();

        logger.info('Invoice created', {
          invoiceId: created.id,
          stripeInvoiceId: data.stripeInvoiceId,
        });

        return created;
      }
    } catch (error) {
      logger.error('Error upserting invoice:', error);
      throw error;
    }
  }

  /**
   * Mark invoice as paid
   */
  async markInvoiceAsPaid(invoiceId: string, paidAt?: Date): Promise<SubscriptionInvoice> {
    try {
      const now = paidAt || new Date();

      const [updated] = await db
        .update(subscriptionInvoices)
        .set({
          paid: true,
          paidAt: now,
          status: 'paid',
          amountRemaining: '0.00',
          updatedAt: now,
        })
        .where(eq(subscriptionInvoices.id, invoiceId))
        .returning();

      logger.info('Invoice marked as paid', { invoiceId, paidAt: now });

      return updated;
    } catch (error) {
      logger.error('Error marking invoice as paid:', error);
      throw error;
    }
  }

  /**
   * Get upcoming invoice (next expected invoice)
   */
  async getUpcomingInvoice(tenantId: string): Promise<SubscriptionInvoice | null> {
    try {
      const now = new Date();

      const [upcoming] = await db
        .select()
        .from(subscriptionInvoices)
        .where(
          and(
            eq(subscriptionInvoices.tenantId, tenantId),
            or(
              eq(subscriptionInvoices.status, 'open'),
              eq(subscriptionInvoices.status, 'draft')
            ),
            gte(subscriptionInvoices.periodEnd, now)
          )
        )
        .orderBy(subscriptionInvoices.periodEnd)
        .limit(1);

      return upcoming || null;
    } catch (error) {
      logger.error('Error getting upcoming invoice:', error);
      throw error;
    }
  }

  /**
   * Get overdue invoices for tenant
   */
  async getOverdueInvoices(tenantId: string): Promise<SubscriptionInvoice[]> {
    try {
      const now = new Date();

      const overdueInvoices = await db
        .select()
        .from(subscriptionInvoices)
        .where(
          and(
            eq(subscriptionInvoices.tenantId, tenantId),
            eq(subscriptionInvoices.paid, false),
            lte(subscriptionInvoices.dueDate, now)
          )
        )
        .orderBy(subscriptionInvoices.dueDate);

      return overdueInvoices;
    } catch (error) {
      logger.error('Error getting overdue invoices:', error);
      throw error;
    }
  }

  /**
   * Calculate total revenue for tenant
   */
  async getTenantRevenue(
    tenantId: string,
    startDate?: Date,
    endDate?: Date
  ): Promise<{
    totalPaid: number;
    totalDue: number;
    invoiceCount: number;
  }> {
    try {
      const conditions = [
        eq(subscriptionInvoices.tenantId, tenantId),
        eq(subscriptionInvoices.paid, true),
      ];

      if (startDate) {
        conditions.push(gte(subscriptionInvoices.paidAt, startDate));
      }

      if (endDate) {
        conditions.push(lte(subscriptionInvoices.paidAt, endDate));
      }

      const paidInvoices = await db
        .select()
        .from(subscriptionInvoices)
        .where(and(...conditions));

      const totalPaid = paidInvoices.reduce(
        (sum, inv) => sum + parseFloat(inv.amountPaid),
        0
      );

      const unpaidInvoices = await db
        .select()
        .from(subscriptionInvoices)
        .where(
          and(
            eq(subscriptionInvoices.tenantId, tenantId),
            eq(subscriptionInvoices.paid, false)
          )
        );

      const totalDue = unpaidInvoices.reduce(
        (sum, inv) => sum + parseFloat(inv.amountRemaining),
        0
      );

      return {
        totalPaid: Math.round(totalPaid * 100) / 100,
        totalDue: Math.round(totalDue * 100) / 100,
        invoiceCount: paidInvoices.length,
      };
    } catch (error) {
      logger.error('Error calculating tenant revenue:', error);
      throw error;
    }
  }

  /**
   * Delete invoice (admin only - for testing)
   */
  async deleteInvoice(invoiceId: string): Promise<void> {
    try {
      await db.delete(subscriptionInvoices).where(eq(subscriptionInvoices.id, invoiceId));

      logger.info('Invoice deleted', { invoiceId });
    } catch (error) {
      logger.error('Error deleting invoice:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const invoiceService = new InvoiceService();
