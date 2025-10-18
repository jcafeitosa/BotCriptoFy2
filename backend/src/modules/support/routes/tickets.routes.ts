/**
 * Tickets Routes
 * API endpoints for support ticket management
 *
 * IMPROVEMENTS:
 * ✅ Rate limiting added
 * ✅ Error handler middleware
 * ✅ Security enhancements
 */

import { Elysia, t } from 'elysia';
import { sessionGuard, requireRole } from '../../auth/middleware/session.middleware';
import { TicketsService } from '../services';
import { errorHandler } from '../middleware/error-handler.middleware';
import { rateLimiters } from '../middleware/rate-limit.middleware';
import logger from '@/utils/logger';

export const ticketsRoutes = new Elysia({ prefix: '/api/v1/support/tickets' })
  .use(sessionGuard)
  .use(requireRole(['ceo', 'admin', 'support_manager', 'support_agent']))
  .use(errorHandler)

  /**
   * POST /api/v1/support/tickets
   * Create new ticket
   * Rate limit: 20 per 5 minutes
   */
  .use(rateLimiters.createTicket())
  .post(
    '/',
    async ({ body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      const ticket = await TicketsService.createTicket(body, userId, tenantId);

      logger.info('Ticket created via API', { ticketId: ticket.id, tenantId });
      return { success: true, data: ticket };
    },
    {
      body: t.Object({
        contactId: t.Optional(t.String()),
        subject: t.String({ minLength: 3, maxLength: 255 }),
        description: t.String({ minLength: 10 }),
        priority: t.Union([t.Literal('low'), t.Literal('medium'), t.Literal('high'), t.Literal('urgent')]),
        category: t.String({ maxLength: 100 }),
        source: t.Union([
          t.Literal('email'),
          t.Literal('phone'),
          t.Literal('chat'),
          t.Literal('web'),
          t.Literal('api'),
        ]),
        assignedTo: t.Optional(t.String()),
        tags: t.Optional(t.Array(t.String())),
        customFields: t.Optional(t.Any()),
      }),
    }
  )

  /**
   * GET /api/v1/support/tickets
   * List tickets with filters
   * Rate limit: 100 per minute
   */
  .use(rateLimiters.listTickets())
  .get('/', async ({ query, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;

    const filters = {
      status: query.status as any,
      priority: query.priority as any,
      category: query.category,
      assignedTo: query.assignedTo,
      contactId: query.contactId,
      source: query.source as any,
      search: query.search,
      page: query.page ? Number(query.page) : 1,
      limit: query.limit ? Number(query.limit) : 20,
      sortBy: query.sortBy as any,
      sortOrder: query.sortOrder as any,
    };

    const result = await TicketsService.listTickets(filters, tenantId);

    return { success: true, data: result };
  })

  /**
   * GET /api/v1/support/tickets/:id
   * Get ticket by ID
   */
  .get('/:id', async ({ params, set, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const ticket = await TicketsService.getTicketById(params.id, tenantId);

    if (!ticket) {
      set.status = 404;
      return { success: false, error: 'Ticket not found' };
    }

    return { success: true, data: ticket };
  })

  /**
   * GET /api/v1/support/tickets/number/:number
   * Get ticket by number
   */
  .get('/number/:number', async ({ params, set, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const ticket = await TicketsService.getTicketByNumber(params.number, tenantId);

    if (!ticket) {
      set.status = 404;
      return { success: false, error: 'Ticket not found' };
    }

    return { success: true, data: ticket };
  })

  /**
   * PATCH /api/v1/support/tickets/:id
   * Update ticket
   * Rate limit: 60 per minute
   */
  .use(rateLimiters.updateOperations())
  .patch(
    '/:id',
    async ({ params, body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      const ticket = await TicketsService.updateTicket(params.id, body, userId, tenantId);

      return { success: true, data: ticket };
    },
    {
      body: t.Object({
        subject: t.Optional(t.String({ minLength: 3, maxLength: 255 })),
        description: t.Optional(t.String({ minLength: 10 })),
        priority: t.Optional(
          t.Union([t.Literal('low'), t.Literal('medium'), t.Literal('high'), t.Literal('urgent')])
        ),
        category: t.Optional(t.String({ maxLength: 100 })),
        assignedTo: t.Optional(t.String()),
        tags: t.Optional(t.Array(t.String())),
        customFields: t.Optional(t.Any()),
      }),
    }
  )

  /**
   * DELETE /api/v1/support/tickets/:id
   * Delete ticket (soft delete)
   * Rate limit: 60 per minute
   */
  .delete('/:id', async ({ params, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    await TicketsService.deleteTicket(params.id, userId, tenantId);

    return { success: true, message: 'Ticket deleted successfully' };
  })

  /**
   * POST /api/v1/support/tickets/:id/assign
   * Assign ticket to user
   * Rate limit: 60 per minute
   */
  .post(
    '/:id/assign',
    async ({ params, body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      const ticket = await TicketsService.assignTicket(params.id, body.assignedTo, userId, tenantId);

      return { success: true, data: ticket };
    },
    {
      body: t.Object({
        assignedTo: t.String(),
      }),
    }
  )

  /**
   * POST /api/v1/support/tickets/:id/status
   * Change ticket status
   * Rate limit: 60 per minute
   */
  .post(
    '/:id/status',
    async ({ params, body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      const ticket = await TicketsService.changeStatus(params.id, body.status, userId, tenantId);

      return { success: true, data: ticket };
    },
    {
      body: t.Object({
        status: t.Union([
          t.Literal('new'),
          t.Literal('open'),
          t.Literal('pending'),
          t.Literal('on_hold'),
          t.Literal('resolved'),
          t.Literal('closed'),
        ]),
      }),
    }
  )

  /**
   * POST /api/v1/support/tickets/:id/resolve
   * Resolve ticket
   */
  .post(
    '/:id/resolve',
    async ({ params, body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      const ticket = await TicketsService.resolveTicket(params.id, body.resolutionNote, userId, tenantId);

      return { success: true, data: ticket };
    },
    {
      body: t.Object({
        resolutionNote: t.String({ minLength: 10 }),
      }),
    }
  )

  /**
   * POST /api/v1/support/tickets/:id/close
   * Close ticket
   */
  .post('/:id/close', async ({ params, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    const ticket = await TicketsService.closeTicket(params.id, userId, tenantId);

    return { success: true, data: ticket };
  })

  /**
   * POST /api/v1/support/tickets/:id/reopen
   * Reopen ticket
   */
  .post('/:id/reopen', async ({ params, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    const ticket = await TicketsService.reopenTicket(params.id, userId, tenantId);

    return { success: true, data: ticket };
  })

  /**
   * POST /api/v1/support/tickets/:id/messages
   * Add message to ticket
   */
  .post(
    '/:id/messages',
    async ({ params, body, session }: any) => {
      const userId = (session as any)?.userId;

      const message = await TicketsService.addMessage(params.id, body, userId);

      return { success: true, data: message };
    },
    {
      body: t.Object({
        message: t.String({ minLength: 1 }),
        isInternal: t.Optional(t.Boolean()),
        isFromCustomer: t.Optional(t.Boolean()),
        attachments: t.Optional(t.Array(t.Any())),
      }),
    }
  )

  /**
   * GET /api/v1/support/tickets/:id/messages
   * Get ticket messages
   */
  .get('/:id/messages', async ({ params }) => {
    const messages = await TicketsService.getTicketMessages(params.id);

    return { success: true, data: messages };
  })

  /**
   * POST /api/v1/support/tickets/:id/satisfaction
   * Rate ticket satisfaction
   */
  .post(
    '/:id/satisfaction',
    async ({ params, body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;

      const ticket = await TicketsService.rateSatisfaction(
        params.id,
        body.rating,
        body.comment,
        tenantId
      );

      return { success: true, data: ticket };
    },
    {
      body: t.Object({
        rating: t.Integer({ minimum: 1, maximum: 5 }),
        comment: t.Optional(t.String()),
      }),
    }
  )

  /**
   * GET /api/v1/support/tickets/:id/timeline
   * Get ticket timeline
   */
  .get('/:id/timeline', async ({ params }) => {
    const timeline = await TicketsService.getTicketTimeline(params.id);

    return { success: true, data: timeline };
  });
