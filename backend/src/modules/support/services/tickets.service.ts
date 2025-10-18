/**
 * Tickets Service (IMPROVED VERSION)
 * Support ticket management with security fixes and best practices
 *
 * IMPROVEMENTS:
 * ✅ SQL Injection prevention (safe queries)
 * ✅ Tenant status validation
 * ✅ Custom error classes
 * ✅ Try-catch wrappers
 * ✅ Safe pagination
 * ✅ Input sanitization
 */

import { db } from '@/db';
import { eq, and, desc, asc, sql, or, isNull, gte, lte, inArray } from 'drizzle-orm';
import logger from '@/utils/logger';
import { cacheManager } from '@/cache/cache-manager';
import { CacheNamespace } from '@/cache/types';
import { tickets, ticketMessages, slaPolices } from '../schema';
import { tenants } from '../../tenants/schema/tenants.schema';
import type {
  Ticket,
  CreateTicketInput,
  UpdateTicketInput,
  TicketFilters,
  CreateMessageInput,
  TicketMessage,
  TicketTimeline,
  TimelineEvent,
  TicketStatus,
} from '../types';
import { generateTicketNumber } from '../utils/ticket-numbering';
import { calculateSLADueDate, calculateFirstResponseTime, calculateResolutionTime } from '../utils/sla-calculator';
import { AutomationsService } from './automations.service';

// IMPORTS DAS MELHORIAS
import {
  safeLikeQuery,
  sanitizeSearchInput,
  safePaginationOffset,
  validateSortColumn,
  validateSortOrder,
  safeDateRange,
  safeInQuery,
  safeAggregations,
} from '../utils/sql-helpers';
import {
  TicketNotFoundError,
  TenantInactiveError,
  DatabaseError,
  CacheError,
  ValidationError,
} from '../errors/support.errors';
import { tryCatchWrapper } from '../middleware/error-handler.middleware';
import { validatePaginationLimits } from '../validation';

/**
 * Allowed sort columns (prevents SQL injection)
 */
const ALLOWED_SORT_COLUMNS = ['createdAt', 'updatedAt', 'priority', 'dueDate'] as const;

export class TicketsService {
  private static readonly CACHE_TTL = 120; // 2 minutes

  /**
   * Validate tenant is active
   * @throws {TenantInactiveError} if tenant is not active
   */
  private static async validateTenant(tenantId: string): Promise<void> {
    return tryCatchWrapper(
      async () => {
        const [tenant] = await db
          .select()
          .from(tenants)
          .where(eq(tenants.id, tenantId))
          .limit(1);

        if (!tenant) {
          throw new TenantInactiveError(tenantId, 'not_found');
        }

        if (tenant.status !== 'active') {
          throw new TenantInactiveError(tenantId, tenant.status);
        }
      },
      'Failed to validate tenant',
      { tenantId }
    );
  }

  /**
   * Create a new ticket
   */
  static async createTicket(
    data: CreateTicketInput,
    userId: string | null,
    tenantId: string
  ): Promise<Ticket> {
    return tryCatchWrapper(
      async () => {
        logger.info('Creating ticket', { subject: data.subject, tenantId });

        // MELHORIA: Validate tenant is active
        await this.validateTenant(tenantId);

        // Generate unique ticket number
        const ticketNumber = await generateTicketNumber(tenantId);

        // Get SLA policy for priority
        let slaId: string | undefined;
        let dueDate: Date | undefined;

        const [slaPolicy] = await db
          .select()
          .from(slaPolices)
          .where(
            and(
              eq(slaPolices.tenantId, tenantId),
              eq(slaPolices.priority, data.priority),
              eq(slaPolices.isActive, true)
            )
          )
          .limit(1);

        if (slaPolicy) {
          slaId = slaPolicy.id;
          dueDate = calculateSLADueDate(new Date(), slaPolicy as any, false);
        }

        // Create ticket
        const [ticket] = await db
          .insert(tickets)
          .values({
            tenantId,
            ticketNumber,
            contactId: data.contactId,
            subject: data.subject,
            description: data.description,
            priority: data.priority,
            status: 'new',
            category: data.category,
            source: data.source,
            assignedTo: data.assignedTo,
            slaId,
            dueDate,
            tags: data.tags || [],
            customFields: data.customFields || {},
            createdBy: userId || undefined,
          })
          .returning();

        // Invalidate cache
        await this.invalidateCache(tenantId);

        // Execute automations (non-blocking)
        this.executeAutomationsAsync(ticket as Ticket, 'on_create');

        logger.info('Ticket created', { ticketId: ticket.id, ticketNumber: ticket.ticketNumber });
        return ticket as Ticket;
      },
      'Failed to create ticket',
      { subject: data.subject, tenantId }
    );
  }

  /**
   * Execute automations asynchronously (don't block ticket creation)
   */
  private static async executeAutomationsAsync(ticket: Ticket, trigger: any): Promise<void> {
    try {
      await AutomationsService.executeAutomation(ticket, trigger);
    } catch (error) {
      logger.error('Error executing automation', {
        error: error instanceof Error ? error.message : String(error),
        ticketId: ticket.id,
        trigger,
      });
      // Don't throw - automations should not block ticket operations
    }
  }

  /**
   * Get ticket by ID
   */
  static async getTicketById(id: string, tenantId: string): Promise<Ticket | null> {
    return tryCatchWrapper(
      async () => {
        const cacheKey = `ticket:${id}`;

        // Try cache first
        try {
          const cached = await cacheManager.get<Ticket>(CacheNamespace.SUPPORT, cacheKey);
          if (cached) {
            return cached;
          }
        } catch (error) {
          logger.warn('Cache get failed', { error, cacheKey });
        }

        const [ticket] = await db
          .select()
          .from(tickets)
          .where(and(eq(tickets.id, id), eq(tickets.tenantId, tenantId), isNull(tickets.deletedAt)))
          .limit(1);

        if (ticket) {
          try {
            await cacheManager.set(CacheNamespace.SUPPORT, cacheKey, ticket as Ticket, this.CACHE_TTL);
          } catch (error) {
            logger.warn('Cache set failed', { error, cacheKey });
          }
        }

        return (ticket as Ticket) || null;
      },
      'Failed to get ticket by ID',
      { id, tenantId }
    );
  }

  /**
   * Get ticket by number
   */
  static async getTicketByNumber(ticketNumber: string, tenantId: string): Promise<Ticket | null> {
    return tryCatchWrapper(
      async () => {
        const cacheKey = `ticket:number:${ticketNumber}`;

        // Try cache first
        try {
          const cached = await cacheManager.get<Ticket>(CacheNamespace.SUPPORT, cacheKey);
          if (cached) {
            return cached;
          }
        } catch (error) {
          logger.warn('Cache get failed', { error, cacheKey });
        }

        const [ticket] = await db
          .select()
          .from(tickets)
          .where(
            and(eq(tickets.ticketNumber, ticketNumber), eq(tickets.tenantId, tenantId), isNull(tickets.deletedAt))
          )
          .limit(1);

        if (ticket) {
          try {
            await cacheManager.set(CacheNamespace.SUPPORT, cacheKey, ticket as Ticket, this.CACHE_TTL);
          } catch (error) {
            logger.warn('Cache set failed', { error, cacheKey });
          }
        }

        return (ticket as Ticket) || null;
      },
      'Failed to get ticket by number',
      { ticketNumber, tenantId }
    );
  }

  /**
   * List tickets with filters and pagination
   * IMPROVED: Safe SQL queries, pagination validation
   */
  static async listTickets(filters: TicketFilters, tenantId: string): Promise<{
    tickets: Ticket[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    return tryCatchWrapper(
      async () => {
        // MELHORIA: Validate pagination limits
        const page = filters.page || 1;
        const limit = Math.min(filters.limit || 20, 100); // Max 100
        validatePaginationLimits(page, limit);

        const offset = safePaginationOffset(page, limit);

        const conditions = [eq(tickets.tenantId, tenantId), isNull(tickets.deletedAt)];

        // Apply filters safely
        if (filters.status) {
          if (Array.isArray(filters.status)) {
            conditions.push(inArray(tickets.status, filters.status));
          } else {
            conditions.push(eq(tickets.status, filters.status));
          }
        }

        if (filters.priority) {
          if (Array.isArray(filters.priority)) {
            conditions.push(inArray(tickets.priority, filters.priority));
          } else {
            conditions.push(eq(tickets.priority, filters.priority));
          }
        }

        if (filters.category) {
          if (Array.isArray(filters.category)) {
            conditions.push(inArray(tickets.category, filters.category));
          } else {
            conditions.push(eq(tickets.category, filters.category));
          }
        }

        if (filters.assignedTo) {
          conditions.push(eq(tickets.assignedTo, filters.assignedTo));
        }

        if (filters.contactId) {
          conditions.push(eq(tickets.contactId, filters.contactId));
        }

        if (filters.source) {
          conditions.push(eq(tickets.source, filters.source));
        }

        // MELHORIA: Safe date range
        if (filters.dateFrom || filters.dateTo) {
          const dateCondition = safeDateRange(tickets.createdAt, filters.dateFrom, filters.dateTo);
          if (dateCondition) {
            conditions.push(dateCondition);
          }
        }

        // MELHORIA: Safe search query (prevents SQL injection)
        if (filters.search) {
          const sanitized = sanitizeSearchInput(filters.search);
          const searchCondition = or(
            safeLikeQuery(tickets.subject, sanitized),
            safeLikeQuery(tickets.description, sanitized),
            safeLikeQuery(tickets.ticketNumber, sanitized)
          );
          if (searchCondition) {
            conditions.push(searchCondition);
          }
        }

        // Get total count
        const [countResult] = await db
          .select({ count: safeAggregations.count(tickets.id) })
          .from(tickets)
          .where(and(...conditions));

        const total = Number(countResult?.count || 0);

        // MELHORIA: Validate sort column (prevents SQL injection)
        const sortBy = validateSortColumn(filters.sortBy || 'createdAt', ALLOWED_SORT_COLUMNS);
        const sortOrder = validateSortOrder(filters.sortOrder || 'desc');
        const orderByColumn = tickets[sortBy];
        const orderFn = sortOrder === 'asc' ? asc : desc;

        // Get tickets
        const results = await db
          .select()
          .from(tickets)
          .where(and(...conditions))
          .orderBy(orderFn(orderByColumn))
          .limit(limit)
          .offset(offset);

        return {
          tickets: results as Ticket[],
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        };
      },
      'Failed to list tickets',
      { tenantId, filters }
    );
  }

  /**
   * Update ticket
   */
  static async updateTicket(
    id: string,
    data: UpdateTicketInput,
    userId: string,
    tenantId: string
  ): Promise<Ticket> {
    return tryCatchWrapper(
      async () => {
        logger.info('Updating ticket', { ticketId: id, tenantId });

        const existingTicket = await this.getTicketById(id, tenantId);
        if (!existingTicket) {
          throw new TicketNotFoundError(id);
        }

        const [updated] = await db
          .update(tickets)
          .set({
            ...data,
            updatedAt: new Date(),
          })
          .where(eq(tickets.id, id))
          .returning();

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await this.invalidateTicketCache(id);

        // Execute automations
        this.executeAutomationsAsync(updated as Ticket, 'on_update');

        logger.info('Ticket updated', { ticketId: id });
        return updated as Ticket;
      },
      'Failed to update ticket',
      { id, tenantId }
    );
  }

  /**
   * Assign ticket to user
   */
  static async assignTicket(id: string, assignedTo: string, userId: string, tenantId: string): Promise<Ticket> {
    return tryCatchWrapper(
      async () => {
        logger.info('Assigning ticket', { ticketId: id, assignedTo, tenantId });

        const [updated] = await db
          .update(tickets)
          .set({
            assignedTo,
            status: 'open',
            updatedAt: new Date(),
          })
          .where(and(eq(tickets.id, id), eq(tickets.tenantId, tenantId)))
          .returning();

        if (!updated) {
          throw new TicketNotFoundError(id);
        }

        // Add timeline event
        await this.addMessage(
          id,
          {
            message: `Ticket assigned to user ${assignedTo}`,
            isInternal: true,
            isFromCustomer: false,
          },
          userId
        );

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await this.invalidateTicketCache(id);

        logger.info('Ticket assigned', { ticketId: id, assignedTo });
        return updated as Ticket;
      },
      'Failed to assign ticket',
      { id, assignedTo, tenantId }
    );
  }

  /**
   * Change ticket status
   */
  static async changeStatus(
    id: string,
    newStatus: TicketStatus,
    userId: string,
    tenantId: string
  ): Promise<Ticket> {
    return tryCatchWrapper(
      async () => {
        logger.info('Changing ticket status', { ticketId: id, newStatus, tenantId });

        const existingTicket = await this.getTicketById(id, tenantId);
        if (!existingTicket) {
          throw new TicketNotFoundError(id);
        }

        const updateData: any = {
          status: newStatus,
          updatedAt: new Date(),
        };

        // Set resolved/closed dates
        if (newStatus === 'resolved' && !existingTicket.resolvedAt) {
          updateData.resolvedAt = new Date();
          updateData.resolutionTime = calculateResolutionTime(existingTicket.createdAt, updateData.resolvedAt);
        }

        if (newStatus === 'closed' && !existingTicket.closedAt) {
          updateData.closedAt = new Date();
        }

        const [updated] = await db.update(tickets).set(updateData).where(eq(tickets.id, id)).returning();

        // Add timeline event
        await this.addMessage(
          id,
          {
            message: `Status changed from ${existingTicket.status} to ${newStatus}`,
            isInternal: true,
            isFromCustomer: false,
          },
          userId
        );

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await this.invalidateTicketCache(id);

        // Execute automations
        this.executeAutomationsAsync(updated as Ticket, 'on_status_change');

        logger.info('Ticket status changed', { ticketId: id, newStatus });
        return updated as Ticket;
      },
      'Failed to change ticket status',
      { id, newStatus, tenantId }
    );
  }

  /**
   * Resolve ticket
   */
  static async resolveTicket(
    id: string,
    resolutionNote: string,
    userId: string,
    tenantId: string
  ): Promise<Ticket> {
    return tryCatchWrapper(
      async () => {
        logger.info('Resolving ticket', { ticketId: id, tenantId });

        // Add resolution note
        await this.addMessage(
          id,
          {
            message: `Ticket resolved: ${resolutionNote}`,
            isInternal: false,
            isFromCustomer: false,
          },
          userId
        );

        // Change status to resolved
        const ticket = await this.changeStatus(id, 'resolved', userId, tenantId);

        logger.info('Ticket resolved', { ticketId: id });
        return ticket;
      },
      'Failed to resolve ticket',
      { id, tenantId }
    );
  }

  /**
   * Close ticket
   */
  static async closeTicket(id: string, userId: string, tenantId: string): Promise<Ticket> {
    return this.changeStatus(id, 'closed', userId, tenantId);
  }

  /**
   * Reopen ticket
   */
  static async reopenTicket(id: string, userId: string, tenantId: string): Promise<Ticket> {
    return tryCatchWrapper(
      async () => {
        logger.info('Reopening ticket', { ticketId: id, tenantId });

        const [updated] = await db
          .update(tickets)
          .set({
            status: 'open',
            resolvedAt: null,
            closedAt: null,
            updatedAt: new Date(),
          })
          .where(and(eq(tickets.id, id), eq(tickets.tenantId, tenantId)))
          .returning();

        if (!updated) {
          throw new TicketNotFoundError(id);
        }

        // Add timeline event
        await this.addMessage(
          id,
          {
            message: 'Ticket reopened',
            isInternal: true,
            isFromCustomer: false,
          },
          userId
        );

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await this.invalidateTicketCache(id);

        logger.info('Ticket reopened', { ticketId: id });
        return updated as Ticket;
      },
      'Failed to reopen ticket',
      { id, tenantId }
    );
  }

  /**
   * Delete ticket (soft delete)
   */
  static async deleteTicket(id: string, userId: string, tenantId: string): Promise<void> {
    return tryCatchWrapper(
      async () => {
        logger.info('Deleting ticket', { ticketId: id, tenantId });

        await db
          .update(tickets)
          .set({ deletedAt: new Date() })
          .where(and(eq(tickets.id, id), eq(tickets.tenantId, tenantId)));

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await this.invalidateTicketCache(id);

        logger.info('Ticket deleted', { ticketId: id });
      },
      'Failed to delete ticket',
      { id, tenantId }
    );
  }

  /**
   * Add message to ticket
   */
  static async addMessage(
    ticketId: string,
    data: CreateMessageInput,
    userId: string | null
  ): Promise<TicketMessage> {
    return tryCatchWrapper(
      async () => {
        logger.info('Adding message to ticket', { ticketId });

        // Get ticket to validate and update first response time
        const [ticket] = await db.select().from(tickets).where(eq(tickets.id, ticketId)).limit(1);

        if (!ticket) {
          throw new TicketNotFoundError(ticketId);
        }

        // Update first response time if this is the first response and not from customer
        if (!ticket.firstResponseTime && !data.isFromCustomer && userId) {
          const firstResponseTime = calculateFirstResponseTime(ticket.createdAt, new Date());
          await db.update(tickets).set({ firstResponseTime }).where(eq(tickets.id, ticketId));
        }

        const [message] = await db
          .insert(ticketMessages)
          .values({
            ticketId,
            message: data.message,
            isInternal: data.isInternal || false,
            isFromCustomer: data.isFromCustomer || false,
            attachments: data.attachments || [],
            createdBy: userId || undefined,
          })
          .returning();

        // Invalidate cache
        try {
          await cacheManager.delete(CacheNamespace.SUPPORT, `ticket:messages:${ticketId}`);
        } catch (error) {
          logger.warn('Failed to invalidate message cache', { error, ticketId });
        }

        logger.info('Message added to ticket', { ticketId, messageId: message.id });
        return message as TicketMessage;
      },
      'Failed to add message',
      { ticketId }
    );
  }

  /**
   * Get ticket messages
   */
  static async getTicketMessages(ticketId: string): Promise<TicketMessage[]> {
    return tryCatchWrapper(
      async () => {
        const cacheKey = `ticket:messages:${ticketId}`;

        // Try cache first
        try {
          const cached = await cacheManager.get<TicketMessage[]>(CacheNamespace.SUPPORT, cacheKey);
          if (cached) {
            return cached;
          }
        } catch (error) {
          logger.warn('Cache get failed', { error, cacheKey });
        }

        const messages = await db
          .select()
          .from(ticketMessages)
          .where(eq(ticketMessages.ticketId, ticketId))
          .orderBy(asc(ticketMessages.createdAt));

        try {
          await cacheManager.set(CacheNamespace.SUPPORT, cacheKey, messages as TicketMessage[], this.CACHE_TTL);
        } catch (error) {
          logger.warn('Cache set failed', { error, cacheKey });
        }

        return messages as TicketMessage[];
      },
      'Failed to get ticket messages',
      { ticketId }
    );
  }

  /**
   * Rate satisfaction
   */
  static async rateSatisfaction(
    ticketId: string,
    rating: number,
    comment: string | undefined,
    tenantId: string
  ): Promise<Ticket> {
    return tryCatchWrapper(
      async () => {
        logger.info('Rating ticket satisfaction', { ticketId, rating });

        if (rating < 1 || rating > 5) {
          throw new ValidationError('Rating must be between 1 and 5', { rating });
        }

        const [updated] = await db
          .update(tickets)
          .set({
            satisfactionRating: rating,
            satisfactionComment: comment,
            updatedAt: new Date(),
          })
          .where(and(eq(tickets.id, ticketId), eq(tickets.tenantId, tenantId)))
          .returning();

        if (!updated) {
          throw new TicketNotFoundError(ticketId);
        }

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await this.invalidateTicketCache(ticketId);

        logger.info('Ticket satisfaction rated', { ticketId, rating });
        return updated as Ticket;
      },
      'Failed to rate satisfaction',
      { ticketId, rating }
    );
  }

  /**
   * Get ticket timeline
   */
  static async getTicketTimeline(ticketId: string): Promise<TicketTimeline> {
    return tryCatchWrapper(
      async () => {
        const messages = await this.getTicketMessages(ticketId);

        const events: TimelineEvent[] = messages.map((msg) => ({
          id: msg.id,
          type: msg.isInternal ? 'note' : 'message',
          description: msg.message,
          userId: msg.createdBy,
          timestamp: msg.createdAt,
        }));

        return {
          ticketId,
          events,
        };
      },
      'Failed to get ticket timeline',
      { ticketId }
    );
  }

  /**
   * Invalidate tickets cache
   */
  private static async invalidateCache(tenantId: string): Promise<void> {
    try {
      await cacheManager.invalidate({ namespace: CacheNamespace.SUPPORT, pattern: `tickets:*` });
    } catch (error) {
      logger.warn('Failed to invalidate cache', { error, tenantId });
    }
  }

  /**
   * Invalidate specific ticket cache
   */
  private static async invalidateTicketCache(ticketId: string): Promise<void> {
    try {
      await cacheManager.delete(CacheNamespace.SUPPORT, `ticket:${ticketId}`);
    } catch (error) {
      logger.warn('Failed to invalidate ticket cache', { error, ticketId });
    }
  }
}
