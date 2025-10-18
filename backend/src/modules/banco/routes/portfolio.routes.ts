/**
 * Portfolio Routes
 *
 * API endpoints for portfolio analytics and statistics
 */

import { Elysia, t } from 'elysia';
import { portfolioService } from '../services/portfolio.service';
import { priceService } from '../services/price.service';
import { sessionGuard, requireTenant } from '../../auth/middleware/session.middleware';
import { requirePermission } from '../../security/middleware/rbac.middleware';
import logger from '@/utils/logger';

export const portfolioRoutes = new Elysia({ prefix: '/api/v1/portfolio' })
  .use(sessionGuard)
  .use(requireTenant)

  /**
   * Get portfolio analytics
   * GET /api/v1/portfolio/analytics
   */
  .get(
    '/analytics',
    async ({ user, tenantId }: any) => {
      logger.info('Getting portfolio analytics', { userId: user.id });

      const result = await portfolioService.getPortfolioAnalytics(user.id, tenantId);

      return result;
    },
    {
      beforeHandle: [requirePermission('wallets', 'read')] as any,
      detail: {
        tags: ['Banco - Portfolio'] as any,
        summary: 'Get portfolio analytics',
        description:
          'Get complete portfolio analytics including total value, P&L, allocation, and top gainers/losers',
      },
    } as any
  )

  /**
   * Get asset statistics
   * GET /api/v1/portfolio/assets/:asset/stats
   */
  .get(
    '/assets/:asset/stats',
    async ({ params, tenantId }: any) => {
      logger.info('Getting asset statistics', { asset: params.asset });

      const result = await portfolioService.getAssetStatistics(params.asset as any, tenantId);

      return result;
    },
    {
      beforeHandle: [requirePermission('wallets', 'read')] as any,
      params: t.Object({
        asset: t.String(),
      }),
      detail: {
        tags: ['Banco - Portfolio'],
        summary: 'Get asset statistics',
        description: 'Get platform-wide statistics for a specific asset',
      },
    } as any
  )

  /**
   * Get wallet activity
   * GET /api/v1/portfolio/wallets/:id/activity
   */
  .get(
    '/wallets/:id/activity',
    async ({ params, query }: any) => {
      logger.info('Getting wallet activity', {
        walletId: params.id,
        days: query.days,
      });

      const days = query.days ? parseInt(query.days) : 30;
      const result = await portfolioService.getWalletActivity(params.id, days);

      return result;
    },
    {
      beforeHandle: [requirePermission('wallets', 'read')] as any,
      params: t.Object({
        id: t.String(),
      }),
      query: t.Object({
        days: t.Optional(t.String()),
      }),
      detail: {
        tags: ['Banco - Portfolio'] as any,
        summary: 'Get wallet activity',
        description: 'Get daily activity statistics for a wallet over a period of days',
      },
    }
  )

  /**
   * Get asset price
   * GET /api/v1/portfolio/prices/:asset
   */
  .get(
    '/prices/:asset',
    async ({ params }: any) => {
      logger.info('Getting asset price', { asset: params.asset });

      const price = await priceService.getPrice(params.asset as any);

      if (!price) {
        return {
          success: false,
          error: 'Price not available for this asset',
        };
      }

      return {
        success: true,
        price,
      };
    },
    {
      beforeHandle: [requirePermission('wallets', 'read')] as any,
      params: t.Object({
        asset: t.Union([
          t.Literal('BTC'), t.Literal('ETH'), t.Literal('USDT'), t.Literal('USDC'), t.Literal('BNB'), t.Literal('SOL'), t.Literal('ADA'), t.Literal('DOT'), t.Literal('MATIC'), t.Literal('AVAX'), t.Literal('BRL'), t.Literal('USD'),
        ]),
      }),
      detail: {
        tags: ['Banco - Prices'] as any,
        summary: 'Get asset price',
        description: 'Get current price for a specific asset from CoinGecko',
      },
    }
  )

  /**
   * Get multiple asset prices
   * POST /api/v1/portfolio/prices
   */
  .post(
    '/prices',
    async ({ body }: any) => {
      logger.info('Getting multiple asset prices', { assets: body.assets });

      const prices = await priceService.getPrices(body.assets as any[]);

      return {
        success: true,
        prices: Object.fromEntries(prices),
      };
    },
    {
      beforeHandle: [requirePermission('wallets', 'read')] as any,
      body: t.Object({
        assets: t.Array(t.Union([
          t.Literal('BTC'), t.Literal('ETH'), t.Literal('USDT'), t.Literal('USDC'), t.Literal('BNB'), t.Literal('SOL'), t.Literal('ADA'), t.Literal('DOT'), t.Literal('MATIC'), t.Literal('AVAX'), t.Literal('BRL'), t.Literal('USD'),
        ])),
      }),
      detail: {
        tags: ['Banco - Prices'] as any,
        summary: 'Get multiple asset prices',
        description: 'Get current prices for multiple assets in a single request',
      },
    }
  )

  /**
   * Convert between assets
   * POST /api/v1/portfolio/convert
   */
  .post(
    '/convert',
    async ({ body }: any) => {
      logger.info('Converting assets', {
        from: body.fromAsset,
        to: body.toAsset,
        amount: body.amount,
      });

      const convertedAmount = await priceService.convert(
        body.amount,
        body.fromAsset as any,
        body.toAsset as any
      );

      if (convertedAmount === null) {
        return {
          success: false,
          error: 'Failed to convert assets',
        };
      }

      return {
        success: true,
        fromAsset: body.fromAsset,
        toAsset: body.toAsset,
        fromAmount: body.amount,
        toAmount: convertedAmount,
      };
    },
    {
      beforeHandle: [requirePermission('trading', 'read')] as any,
      body: t.Object({
        fromAsset: t.Union([
          t.Literal('BTC'), t.Literal('ETH'), t.Literal('USDT'), t.Literal('USDC'), t.Literal('BNB'), t.Literal('SOL'), t.Literal('ADA'), t.Literal('DOT'), t.Literal('MATIC'), t.Literal('AVAX'), t.Literal('BRL'), t.Literal('USD'),
        ]),
        toAsset: t.Union([
          t.Literal('BTC'), t.Literal('ETH'), t.Literal('USDT'), t.Literal('USDC'), t.Literal('BNB'), t.Literal('SOL'), t.Literal('ADA'), t.Literal('DOT'), t.Literal('MATIC'), t.Literal('AVAX'), t.Literal('BRL'), t.Literal('USD'),
        ]),
        amount: t.Number({ minimum: 0.00000001 }),
      }),
      detail: {
        tags: ['Banco - Prices'] as any,
        summary: 'Convert between assets',
        description: 'Convert an amount from one asset to another using current prices',
      },
    }
  )

  /**
   * Update portfolio allocation
   * POST /api/v1/portfolio/update-allocation
   */
  .post(
    '/update-allocation',
    async ({ user }: any) => {
      logger.info('Updating portfolio allocation', { userId: user.id });

      await portfolioService.calculatePortfolioAllocation(user.id);

      return {
        success: true,
        message: 'Portfolio allocation updated successfully',
      };
    },
    {
      beforeHandle: [requirePermission('trading', 'read')] as any,
      detail: {
        tags: ['Banco - Portfolio'] as any,
        summary: 'Update portfolio allocation',
        description: 'Recalculate and update asset allocation percentages for user portfolio',
      },
    }
  );
