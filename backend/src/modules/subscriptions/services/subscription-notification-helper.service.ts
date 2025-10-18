/**
 * Subscription Notification Helper Service
 * Integrates with centralized notification module for subscription-related notifications
 * Maintains rich billing metadata in subscription_notifications table
 */

import { db } from '@/db';
import { eq, and } from 'drizzle-orm';
import { subscriptionNotifications } from '../schema/subscription-history.schema';
import { sendNotification } from '@/modules/notifications';
import type { NotificationType } from '@/modules/notifications/types/notification.types';
import logger from '@/utils/logger';

export class SubscriptionNotificationHelper {
  /**
   * Send trial ending notification
   */
  async sendTrialEndingNotification(
    tenantId: string,
    userId: string,
    daysRemaining: number,
    planName: string
  ): Promise<void> {
    try {
      // Create rich metadata record
      const [notificationRecord] = await db
        .insert(subscriptionNotifications)
        .values({
          tenantId,
          userId,
          notificationType: 'trial_ending',
          notificationCategory: 'billing',
          priority: 'high',
          title: `Your ${planName} trial ends in ${daysRemaining} days`,
          message: `Your trial period for ${planName} will end in ${daysRemaining} days. Add a payment method to continue using premium features.`,
          actionUrl: '/billing/payment-method',
          actionLabel: 'Add Payment Method',
          channels: ['in_app', 'email'],
          isRead: false,
          isSent: false,
          metadata: {
            planName,
            daysRemaining,
            notificationType: 'trial_ending',
          },
        })
        .returning();

      // Send via centralized notification system
      await sendNotification({
        userId,
        tenantId,
        type: 'email',
        category: 'billing',
        priority: 'high',
        subject: `Your ${planName} trial ends in ${daysRemaining} days`,
        content: `Your trial period for ${planName} will end in ${daysRemaining} days. Add a payment method to continue using premium features.`,
        metadata: {
          subscriptionNotificationId: notificationRecord.id,
          planName,
          daysRemaining,
          actionUrl: '/billing/payment-method',
        },
      });

      // Mark as sent
      await db
        .update(subscriptionNotifications)
        .set({
          isSent: true,
          sentAt: new Date(),
        })
        .where(eq(subscriptionNotifications.id, notificationRecord.id));

      logger.info('Trial ending notification sent', {
        tenantId,
        userId,
        daysRemaining,
        planName,
      });
    } catch (error) {
      logger.error('Error sending trial ending notification:', error);
      throw error;
    }
  }

  /**
   * Send payment failed notification
   */
  async sendPaymentFailedNotification(
    tenantId: string,
    userId: string,
    amount: string,
    currency: string,
    nextAttemptDate?: Date
  ): Promise<void> {
    try {
      const nextAttemptText = nextAttemptDate
        ? ` Next attempt on ${nextAttemptDate.toLocaleDateString()}.`
        : '';

      const [notificationRecord] = await db
        .insert(subscriptionNotifications)
        .values({
          tenantId,
          userId,
          notificationType: 'payment_failed',
          notificationCategory: 'billing',
          priority: 'urgent',
          title: 'Payment Failed',
          message: `We couldn't process your payment of ${currency} ${amount}. Please update your payment method to avoid service interruption.${nextAttemptText}`,
          actionUrl: '/billing/payment-method',
          actionLabel: 'Update Payment',
          channels: ['in_app', 'email'],
          isRead: false,
          isSent: false,
          metadata: {
            amount,
            currency,
            nextAttemptDate,
          },
        })
        .returning();

      await sendNotification({
        userId,
        tenantId,
        type: 'email',
        category: 'billing',
        priority: 'urgent',
        subject: 'Payment Failed - Action Required',
        content: `We couldn't process your payment of ${currency} ${amount}. Please update your payment method to avoid service interruption.${nextAttemptText}`,
        metadata: {
          subscriptionNotificationId: notificationRecord.id,
          amount,
          currency,
          nextAttemptDate,
          actionUrl: '/billing/payment-method',
        },
      });

      await db
        .update(subscriptionNotifications)
        .set({
          isSent: true,
          sentAt: new Date(),
        })
        .where(eq(subscriptionNotifications.id, notificationRecord.id));

      logger.info('Payment failed notification sent', {
        tenantId,
        userId,
        amount,
        currency,
      });
    } catch (error) {
      logger.error('Error sending payment failed notification:', error);
      throw error;
    }
  }

  /**
   * Send payment succeeded notification
   */
  async sendPaymentSucceededNotification(
    tenantId: string,
    userId: string,
    amount: string,
    currency: string,
    invoiceUrl?: string
  ): Promise<void> {
    try {
      const [notificationRecord] = await db
        .insert(subscriptionNotifications)
        .values({
          tenantId,
          userId,
          notificationType: 'payment_succeeded',
          notificationCategory: 'billing',
          priority: 'normal',
          title: 'Payment Received',
          message: `Your payment of ${currency} ${amount} was successfully processed. Thank you!`,
          actionUrl: invoiceUrl || '/billing/invoices',
          actionLabel: 'View Invoice',
          channels: ['in_app', 'email'],
          isRead: false,
          isSent: false,
          metadata: {
            amount,
            currency,
            invoiceUrl,
          },
        })
        .returning();

      await sendNotification({
        userId,
        tenantId,
        type: 'email',
        category: 'billing',
        priority: 'normal',
        subject: 'Payment Received - Thank You',
        content: `Your payment of ${currency} ${amount} was successfully processed. Thank you for your continued support!`,
        metadata: {
          subscriptionNotificationId: notificationRecord.id,
          amount,
          currency,
          invoiceUrl,
        },
      });

      await db
        .update(subscriptionNotifications)
        .set({
          isSent: true,
          sentAt: new Date(),
        })
        .where(eq(subscriptionNotifications.id, notificationRecord.id));

      logger.info('Payment succeeded notification sent', {
        tenantId,
        userId,
        amount,
        currency,
      });
    } catch (error) {
      logger.error('Error sending payment succeeded notification:', error);
      throw error;
    }
  }

  /**
   * Send limit reached notification
   */
  async sendLimitReachedNotification(
    tenantId: string,
    userId: string,
    limitType: string,
    currentUsage: number,
    limit: number
  ): Promise<void> {
    try {
      const [notificationRecord] = await db
        .insert(subscriptionNotifications)
        .values({
          tenantId,
          userId,
          notificationType: 'limit_reached',
          notificationCategory: 'billing',
          priority: 'high',
          title: `${limitType} Limit Reached`,
          message: `You've reached your ${limitType} limit (${currentUsage}/${limit}). Upgrade your plan to increase limits.`,
          actionUrl: '/billing/upgrade',
          actionLabel: 'Upgrade Plan',
          channels: ['in_app'],
          isRead: false,
          isSent: false,
          metadata: {
            limitType,
            currentUsage,
            limit,
          },
        })
        .returning();

      await sendNotification({
        userId,
        tenantId,
        type: 'in_app',
        category: 'billing',
        priority: 'high',
        subject: `${limitType} Limit Reached`,
        content: `You've reached your ${limitType} limit (${currentUsage}/${limit}). Upgrade your plan to increase limits.`,
        metadata: {
          subscriptionNotificationId: notificationRecord.id,
          limitType,
          currentUsage,
          limit,
          actionUrl: '/billing/upgrade',
        },
      });

      await db
        .update(subscriptionNotifications)
        .set({
          isSent: true,
          sentAt: new Date(),
        })
        .where(eq(subscriptionNotifications.id, notificationRecord.id));

      logger.info('Limit reached notification sent', {
        tenantId,
        userId,
        limitType,
        currentUsage,
        limit,
      });
    } catch (error) {
      logger.error('Error sending limit reached notification:', error);
      throw error;
    }
  }

  /**
   * Send subscription canceled notification
   */
  async sendSubscriptionCanceledNotification(
    tenantId: string,
    userId: string,
    planName: string,
    canceledAt: Date,
    reason?: string
  ): Promise<void> {
    try {
      const [notificationRecord] = await db
        .insert(subscriptionNotifications)
        .values({
          tenantId,
          userId,
          notificationType: 'subscription_canceled',
          notificationCategory: 'billing',
          priority: 'high',
          title: 'Subscription Canceled',
          message: `Your ${planName} subscription has been canceled. ${reason ? `Reason: ${reason}` : ''}`,
          actionUrl: '/billing/plans',
          actionLabel: 'View Plans',
          channels: ['in_app', 'email'],
          isRead: false,
          isSent: false,
          metadata: {
            planName,
            canceledAt,
            reason,
          },
        })
        .returning();

      await sendNotification({
        userId,
        tenantId,
        type: 'email',
        category: 'billing',
        priority: 'high',
        subject: 'Subscription Canceled',
        content: `Your ${planName} subscription has been canceled. We're sorry to see you go! ${reason ? `Reason: ${reason}` : ''}`,
        metadata: {
          subscriptionNotificationId: notificationRecord.id,
          planName,
          canceledAt,
          reason,
        },
      });

      await db
        .update(subscriptionNotifications)
        .set({
          isSent: true,
          sentAt: new Date(),
        })
        .where(eq(subscriptionNotifications.id, notificationRecord.id));

      logger.info('Subscription canceled notification sent', {
        tenantId,
        userId,
        planName,
      });
    } catch (error) {
      logger.error('Error sending subscription canceled notification:', error);
      throw error;
    }
  }

  /**
   * Send subscription renewed notification
   */
  async sendSubscriptionRenewedNotification(
    tenantId: string,
    userId: string,
    planName: string,
    amount: string,
    currency: string,
    nextBillingDate: Date
  ): Promise<void> {
    try {
      const [notificationRecord] = await db
        .insert(subscriptionNotifications)
        .values({
          tenantId,
          userId,
          notificationType: 'subscription_renewed',
          notificationCategory: 'billing',
          priority: 'normal',
          title: 'Subscription Renewed',
          message: `Your ${planName} subscription has been renewed for ${currency} ${amount}. Next billing date: ${nextBillingDate.toLocaleDateString()}.`,
          actionUrl: '/billing/invoices',
          actionLabel: 'View Invoices',
          channels: ['in_app', 'email'],
          isRead: false,
          isSent: false,
          metadata: {
            planName,
            amount,
            currency,
            nextBillingDate,
          },
        })
        .returning();

      await sendNotification({
        userId,
        tenantId,
        type: 'email',
        category: 'billing',
        priority: 'normal',
        subject: 'Subscription Renewed - Thank You',
        content: `Your ${planName} subscription has been renewed for ${currency} ${amount}. Next billing date: ${nextBillingDate.toLocaleDateString()}. Thank you for your continued support!`,
        metadata: {
          subscriptionNotificationId: notificationRecord.id,
          planName,
          amount,
          currency,
          nextBillingDate,
        },
      });

      await db
        .update(subscriptionNotifications)
        .set({
          isSent: true,
          sentAt: new Date(),
        })
        .where(eq(subscriptionNotifications.id, notificationRecord.id));

      logger.info('Subscription renewed notification sent', {
        tenantId,
        userId,
        planName,
        amount,
      });
    } catch (error) {
      logger.error('Error sending subscription renewed notification:', error);
      throw error;
    }
  }

  /**
   * Get unread notifications count for tenant
   */
  async getUnreadCount(tenantId: string): Promise<number> {
    try {
      const notifications = await db
        .select()
        .from(subscriptionNotifications)
        .where(
          and(
            eq(subscriptionNotifications.tenantId, tenantId),
            eq(subscriptionNotifications.isRead, false)
          )
        );

      return notifications.length;
    } catch (error) {
      logger.error('Error getting unread count:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const subscriptionNotificationHelper = new SubscriptionNotificationHelper();
