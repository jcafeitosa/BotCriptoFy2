/**
 * Invoice Routes
 * Routes for viewing and managing subscription invoices
 */

import { Elysia, t } from 'elysia';
import { sessionGuard, requireTenant } from '../../auth/middleware/session.middleware';
import { invoiceService } from '../services/invoice.service';
import logger from '@/utils/logger';

export const invoiceSubscriptionRoutes = new Elysia({ prefix: '/subscriptions/invoices' })
  .use(sessionGuard)
  .use(requireTenant)

  // Get all invoices for tenant
  .get('/', async ({ tenantId, query, set }) => {
    try {
      const { status, startDate, endDate, page, pageSize } = query;

      const filters = {
        status,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        page: page ? parseInt(page) : 1,
        pageSize: pageSize ? parseInt(pageSize) : 20,
      };

      const result = await invoiceService.getTenantInvoices(tenantId, filters);

      return {
        success: true,
        data: result.invoices,
        meta: {
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
        },
      };
    } catch (error) {
      logger.error('Error getting invoices:', error);
      set.status = 500;
      return {
        success: false,
        error: 'Failed to fetch invoices',
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }, {
    query: t.Object({
      status: t.Optional(t.String({ description: 'Filter by status (paid, open, void, etc.)' })),
      startDate: t.Optional(t.String({ description: 'Start date (ISO 8601)' })),
      endDate: t.Optional(t.String({ description: 'End date (ISO 8601)' })),
      page: t.Optional(t.String({ description: 'Page number (default: 1)' })),
      pageSize: t.Optional(t.String({ description: 'Items per page (default: 20)' })),
    }),
    detail: {
      tags: ['Subscriptions - Invoices'],
      summary: 'Get invoices',
      description: 'Returns all invoices for the authenticated tenant with optional filtering',
    },
  })

  // Get specific invoice by ID
  .get('/:id', async ({ tenantId, params, set }) => {
    try {
      const invoice = await invoiceService.getInvoiceById(params.id);

      // Security check: ensure invoice belongs to tenant
      if (invoice.tenantId !== tenantId) {
        set.status = 403;
        return {
          success: false,
          error: 'Forbidden',
          message: 'You do not have access to this invoice',
        };
      }

      return {
        success: true,
        data: invoice,
      };
    } catch (error) {
      logger.error('Error getting invoice:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        set.status = 404;
        return {
          success: false,
          error: 'Invoice not found',
          message: error.message,
        };
      }

      set.status = 500;
      return {
        success: false,
        error: 'Failed to fetch invoice',
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }, {
    params: t.Object({
      id: t.String({ description: 'Invoice ID' }),
    }),
    detail: {
      tags: ['Subscriptions - Invoices'],
      summary: 'Get invoice by ID',
      description: 'Returns a specific invoice with full details',
    },
  })

  // Get upcoming invoice
  .get('/upcoming/preview', async ({ tenantId, set }) => {
    try {
      const upcoming = await invoiceService.getUpcomingInvoice(tenantId);

      if (!upcoming) {
        return {
          success: true,
          data: null,
          message: 'No upcoming invoice found',
        };
      }

      return {
        success: true,
        data: upcoming,
      };
    } catch (error) {
      logger.error('Error getting upcoming invoice:', error);
      set.status = 500;
      return {
        success: false,
        error: 'Failed to fetch upcoming invoice',
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }, {
    detail: {
      tags: ['Subscriptions - Invoices'],
      summary: 'Get upcoming invoice',
      description: 'Returns the next expected invoice (if any)',
    },
  })

  // Get overdue invoices
  .get('/overdue/list', async ({ tenantId, set }) => {
    try {
      const overdueInvoices = await invoiceService.getOverdueInvoices(tenantId);

      return {
        success: true,
        data: overdueInvoices,
        meta: {
          total: overdueInvoices.length,
        },
      };
    } catch (error) {
      logger.error('Error getting overdue invoices:', error);
      set.status = 500;
      return {
        success: false,
        error: 'Failed to fetch overdue invoices',
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }, {
    detail: {
      tags: ['Subscriptions - Invoices'],
      summary: 'Get overdue invoices',
      description: 'Returns all overdue (unpaid past due date) invoices',
    },
  })

  // Get revenue summary
  .get('/revenue/summary', async ({ tenantId, query, set }) => {
    try {
      const { startDate, endDate } = query;

      const revenue = await invoiceService.getTenantRevenue(
        tenantId,
        startDate ? new Date(startDate) : undefined,
        endDate ? new Date(endDate) : undefined
      );

      return {
        success: true,
        data: revenue,
      };
    } catch (error) {
      logger.error('Error getting revenue summary:', error);
      set.status = 500;
      return {
        success: false,
        error: 'Failed to fetch revenue summary',
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }, {
    query: t.Object({
      startDate: t.Optional(t.String({ description: 'Start date (ISO 8601)' })),
      endDate: t.Optional(t.String({ description: 'End date (ISO 8601)' })),
    }),
    detail: {
      tags: ['Subscriptions - Invoices'],
      summary: 'Get revenue summary',
      description: 'Returns total paid, total due, and invoice count for the tenant',
    },
  });
