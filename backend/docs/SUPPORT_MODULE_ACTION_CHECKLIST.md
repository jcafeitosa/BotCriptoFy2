# Support Module - Action Checklist

**Track progress on fixing identified issues**
**Update this file as you complete tasks**

---

## WEEK 1: CRITICAL FIXES (P0) - 24.5 hours

### Day 1-2: Security Vulnerabilities (16h)

#### [ ] 1. SQL Injection Fix (2h)
- [ ] Read `IMPLEMENTATION_EXAMPLES.md` section 2
- [ ] Create `utils/query-helpers.ts`
- [ ] Implement `sanitizeSearchTerm()`
- [ ] Implement `createSearchCondition()`
- [ ] Update `tickets.service.ts` line 165-169
- [ ] Update `knowledge-base.service.ts` line 78-81
- [ ] Test with malicious inputs: `'; DROP TABLE users; --`
- [ ] Run SQL injection scanner
- [ ] Code review by security specialist

**Acceptance Criteria:**
- [ ] No direct string interpolation in SQL
- [ ] All search queries use parameterized statements
- [ ] SQL injection tests pass

---

#### [ ] 2. Zod Validation Implementation (8h)
- [ ] Read `IMPLEMENTATION_EXAMPLES.md` section 1
- [ ] Create `schema/validation.schema.ts`
- [ ] Copy all Zod schemas from examples
- [ ] Install dependencies: `bun add zod`
- [ ] Update `tickets.service.ts`:
  - [ ] Import `CreateTicketSchema`
  - [ ] Add validation in `createTicket()`
  - [ ] Add validation in `updateTicket()`
  - [ ] Add validation in `addMessage()`
- [ ] Update `sla.service.ts`:
  - [ ] Add validation in `createSLAPolicy()`
  - [ ] Add validation in `updateSLAPolicy()`
- [ ] Update `knowledge-base.service.ts`:
  - [ ] Add validation in `createArticle()`
  - [ ] Add validation in `updateArticle()`
- [ ] Update `automations.service.ts`:
  - [ ] Add validation in `createAutomation()`
  - [ ] Add validation in `updateAutomation()`
- [ ] Update `canned-responses.service.ts`:
  - [ ] Add validation in `createResponse()`
  - [ ] Add validation in `updateResponse()`
- [ ] Test validation errors
- [ ] Update API documentation

**Acceptance Criteria:**
- [ ] All service methods use Zod validation
- [ ] Validation errors return clear messages
- [ ] 100% Zod coverage on inputs

---

#### [ ] 3. Rate Limiting (4h)
- [ ] Read `IMPLEMENTATION_EXAMPLES.md` section 4
- [ ] Create `middleware/rate-limiter.middleware.ts`
- [ ] Install dependencies: `bun add ioredis`
- [ ] Configure Redis connection
- [ ] Update `routes/tickets.routes.ts`:
  - [ ] Add global rate limiter (100/15min)
  - [ ] Add POST /tickets limiter (10/min)
  - [ ] Add GET /tickets limiter (20/min)
  - [ ] Add GET /tickets/:id limiter (50/min)
- [ ] Update all other route files
- [ ] Test rate limiting
- [ ] Add rate limit headers
- [ ] Document rate limits in API docs

**Acceptance Criteria:**
- [ ] All routes have rate limiting
- [ ] Redis-based storage
- [ ] Rate limit headers present
- [ ] 429 status on exceeded limit

---

#### [ ] 4. File Upload Validation (6h)
- [ ] Read analysis report section 1.5
- [ ] Create `utils/file-validator.ts`
- [ ] Define `ALLOWED_MIME_TYPES`
- [ ] Define `MAX_FILE_SIZE`
- [ ] Implement `validateFileUpload()`
- [ ] Update `FileAttachmentSchema` in Zod
- [ ] Update `tickets.service.ts` `addMessage()`:
  - [ ] Validate each attachment
  - [ ] Check file size
  - [ ] Check MIME type
  - [ ] Check filename for path traversal
- [ ] Configure S3 bucket for file storage
- [ ] Implement virus scanning (ClamAV or AWS GuardDuty)
- [ ] Test file upload with malicious files
- [ ] Test file upload with large files
- [ ] Add file storage documentation

**Acceptance Criteria:**
- [ ] Only allowed file types accepted
- [ ] Max file size enforced (10MB)
- [ ] Path traversal prevented
- [ ] Virus scanning operational

---

### Day 3: Performance Fixes (8.5h)

#### [ ] 5. N+1 Query Fix in Analytics (4h)
- [ ] Read `IMPLEMENTATION_EXAMPLES.md` section 5
- [ ] Create `services/analytics.service.optimized.ts`
- [ ] Copy optimized implementation
- [ ] Update `getTicketStats()` to use SQL aggregations
- [ ] Update `getTicketsOverTime()` to use GROUP BY
- [ ] Update `getAgentPerformanceMetrics()` to use aggregations
- [ ] Run benchmarks with 100k tickets
- [ ] Compare old vs new performance
- [ ] Update route imports
- [ ] Delete old service file

**Acceptance Criteria:**
- [ ] No in-memory ticket loops
- [ ] All stats use SQL aggregations
- [ ] <1s query time with 100k tickets
- [ ] Memory usage <100MB

---

#### [ ] 6. Pagination Limits (0.5h)
- [ ] Update `tickets.service.ts` line 125:
  ```typescript
  const limit = Math.min(filters.limit || 20, 100);
  ```
- [ ] Update `knowledge-base.service.ts`
- [ ] Update all other list methods
- [ ] Test with `?limit=10000` (should cap at 100)
- [ ] Document max limit in API docs

**Acceptance Criteria:**
- [ ] Max 100 items per page
- [ ] Default 20 items per page
- [ ] API docs updated

---

#### [ ] 7. Database Indexes (2h)
- [ ] Read analysis report section 3.2
- [ ] Create migration file
- [ ] Add composite indexes:
  ```sql
  CREATE INDEX tickets_tenant_status_idx ON tickets(tenant_id, status);
  CREATE INDEX tickets_tenant_priority_idx ON tickets(tenant_id, priority);
  CREATE INDEX tickets_tenant_assigned_idx ON tickets(tenant_id, assigned_to);
  CREATE INDEX tickets_tenant_category_idx ON tickets(tenant_id, category);
  CREATE INDEX tickets_tenant_created_idx ON tickets(tenant_id, created_at);
  CREATE INDEX tickets_search_idx ON tickets USING gin(to_tsvector('english', subject || ' ' || description));
  ```
- [ ] Run migration on dev database
- [ ] Test query performance
- [ ] Run EXPLAIN ANALYZE on common queries
- [ ] Document index strategy

**Acceptance Criteria:**
- [ ] 6 new indexes created
- [ ] Query time <100ms
- [ ] EXPLAIN shows index usage

---

#### [ ] 8. Business Hours Optimization (2h)
- [ ] Read analysis report section 3.7
- [ ] Update `utils/business-hours.ts`
- [ ] Replace minute-by-minute loop with chunk calculation
- [ ] Test with large SLAs (10,000+ minutes)
- [ ] Benchmark old vs new
- [ ] Update tests

**Acceptance Criteria:**
- [ ] 1000x faster for large SLAs
- [ ] Maintains accuracy
- [ ] All tests pass

---

## WEEK 2-3: SECURITY & TESTING (P1) - 78 hours

### [ ] 9. Authorization Checks (6h)
- [ ] Read analysis report section 1.6
- [ ] Create `middleware/authorization.middleware.ts`
- [ ] Implement `canViewTicket()`
- [ ] Implement `canUpdateTicket()`
- [ ] Implement `canDeleteTicket()`
- [ ] Update all route handlers
- [ ] Test with different user roles
- [ ] Test cross-tenant access (should fail)

**Acceptance Criteria:**
- [ ] Users can't access other tenant's data
- [ ] Role-based access control works
- [ ] 403 status on unauthorized access

---

### [ ] 10. Filter Internal Notes (2h)
- [ ] Read analysis report section 1.7
- [ ] Update `getTicketMessages()` signature
- [ ] Add `userId` and `userRoles` parameters
- [ ] Filter internal notes for customers
- [ ] Test with customer account
- [ ] Test with agent account

**Acceptance Criteria:**
- [ ] Customers don't see internal notes
- [ ] Agents see all messages
- [ ] Tests pass

---

### [ ] 11. Audit Logging (8h)
- [ ] Read analysis report section 1.8
- [ ] Create `schema/audit-logs.schema.ts`
- [ ] Create migration for audit_logs table
- [ ] Create `services/audit-log.service.ts`
- [ ] Add audit logging to:
  - [ ] Ticket creation/update/deletion
  - [ ] Status changes
  - [ ] Assignment changes
  - [ ] SLA policy changes
  - [ ] Automation executions
- [ ] Create audit log viewer route
- [ ] Test audit logging

**Acceptance Criteria:**
- [ ] All critical actions logged
- [ ] Logs include user, IP, timestamp
- [ ] Audit viewer works

---

### [ ] 12. Centralized Error Handling (8h)
- [ ] Read `IMPLEMENTATION_EXAMPLES.md` section 3
- [ ] Create `utils/errors.ts`
- [ ] Create `middleware/error-handler.middleware.ts`
- [ ] Update all routes to use new errors
- [ ] Replace try-catch with throw
- [ ] Test error responses
- [ ] Update API documentation

**Acceptance Criteria:**
- [ ] Consistent error format
- [ ] Proper status codes
- [ ] Error middleware catches all errors

---

### [ ] 13. Email Notifications (12h)
- [ ] Read analysis report section 2.1
- [ ] Install `bun add nodemailer`
- [ ] Create `services/notification.service.ts`
- [ ] Configure SMTP settings
- [ ] Create email templates
- [ ] Integrate with ticket creation
- [ ] Integrate with assignment changes
- [ ] Integrate with status changes
- [ ] Integrate with new messages
- [ ] Integrate with SLA breach warnings
- [ ] Test email delivery
- [ ] Add email queue (Bull/BullMQ)

**Acceptance Criteria:**
- [ ] Emails sent on all events
- [ ] Templates are professional
- [ ] Queue handles failures
- [ ] Retries work

---

### [ ] 14. Service Unit Tests (40h)
- [ ] Read `IMPLEMENTATION_EXAMPLES.md` section 5
- [ ] Create `__tests__/services/tickets.service.test.ts`
- [ ] Create `__tests__/services/sla.service.test.ts`
- [ ] Create `__tests__/services/analytics.service.test.ts`
- [ ] Create `__tests__/services/automations.service.test.ts`
- [ ] Create `__tests__/services/knowledge-base.service.test.ts`
- [ ] Create `__tests__/services/canned-responses.service.test.ts`
- [ ] Write tests for:
  - [ ] Happy paths
  - [ ] Error scenarios
  - [ ] Edge cases
  - [ ] Tenant isolation
  - [ ] Concurrent access
- [ ] Achieve >80% coverage
- [ ] Run tests in CI/CD

**Acceptance Criteria:**
- [ ] 80%+ coverage
- [ ] All tests pass
- [ ] CI/CD integration

---

## WEEK 4-5: FEATURES & QUALITY (P1-P2) - 72 hours

### [ ] 15. WebSocket Real-time Updates (12h)
- [ ] Read analysis report section 2.3
- [ ] Create `routes/tickets.websocket.ts`
- [ ] Implement WebSocket connection
- [ ] Use Redis pub/sub for scaling
- [ ] Broadcast ticket updates
- [ ] Broadcast new messages
- [ ] Broadcast assignments
- [ ] Test with multiple clients
- [ ] Test scalability

**Acceptance Criteria:**
- [ ] Real-time updates work
- [ ] Scales horizontally
- [ ] Low latency (<100ms)

---

### [ ] 16. Full-text Search (3h)
- [ ] Read analysis report section 3.5
- [ ] Update search queries to use PostgreSQL full-text search
- [ ] Use `to_tsvector` and `plainto_tsquery`
- [ ] Test search performance
- [ ] Test search relevance

**Acceptance Criteria:**
- [ ] Search <500ms
- [ ] Relevant results
- [ ] Uses index

---

### [ ] 17. Webhook Support (16h)
- [ ] Read analysis report section 2.2
- [ ] Create `schema/webhook-subscriptions.schema.ts`
- [ ] Create `services/webhook.service.ts`
- [ ] Create webhook routes
- [ ] Implement signature verification
- [ ] Implement retry logic
- [ ] Test with sample endpoint
- [ ] Document webhook API

**Acceptance Criteria:**
- [ ] Webhooks fire on events
- [ ] Signatures verify
- [ ] Retries work

---

### [ ] 18. Ticket Merging (8h)
- [ ] Read analysis report section 2.4
- [ ] Create `mergeTickets()` method
- [ ] Create route
- [ ] Test merging
- [ ] Test rollback

**Acceptance Criteria:**
- [ ] Merges tickets correctly
- [ ] Preserves all messages
- [ ] Transaction-safe

---

### [ ] 19. Integration Tests (24h)
- [ ] Create `__tests__/integration/tickets.api.test.ts`
- [ ] Test full API flows
- [ ] Test authentication
- [ ] Test authorization
- [ ] Test error cases
- [ ] Test rate limiting
- [ ] Run in CI/CD

**Acceptance Criteria:**
- [ ] All endpoints tested
- [ ] Tests are fast (<5min)
- [ ] CI/CD passes

---

### [ ] 20. Code Refactoring (6h)
- [ ] Remove code duplication
- [ ] Extract route helpers
- [ ] Add constants file
- [ ] Improve type safety
- [ ] Add JSDoc comments

**Acceptance Criteria:**
- [ ] DRY principle followed
- [ ] Code is readable
- [ ] Types are strict

---

### [ ] 21. Full-text Search Optimization (3h)
- [ ] Implement full-text search
- [ ] Add search index
- [ ] Test performance

**Acceptance Criteria:**
- [ ] Search <500ms
- [ ] Index used

---

## BACKLOG (P2-P3) - 40 hours

### [ ] 22. Ticket Templates (6h)
### [ ] 23. Bulk Operations (4h)
### [ ] 24. Ticket Export (6h)
### [ ] 25. Priority Auto-escalation (4h)
### [ ] 26. Ticket Watchers (8h)
### [ ] 27. Cache Stampede Prevention (4h)
### [ ] 28. Load Testing (8h)

---

## FINAL CHECKS

### [ ] Security Audit
- [ ] Run SonarQube scan
- [ ] Run SQL injection scanner
- [ ] Run XSS scanner
- [ ] Review code with security specialist
- [ ] Fix all critical/high issues

### [ ] Performance Audit
- [ ] Run load tests (100 concurrent users)
- [ ] Measure API response times
- [ ] Check database query performance
- [ ] Check memory usage
- [ ] Optimize bottlenecks

### [ ] Quality Audit
- [ ] Run TypeScript compiler in strict mode
- [ ] Run ESLint
- [ ] Check test coverage (>80%)
- [ ] Review code with tech lead
- [ ] Update documentation

### [ ] Deployment Checklist
- [ ] Backup database
- [ ] Run migrations
- [ ] Deploy to staging
- [ ] Test on staging
- [ ] Deploy to production
- [ ] Monitor logs
- [ ] Monitor metrics

---

## PROGRESS TRACKING

```
WEEK 1: Critical Fixes
[▓▓▓▓▓▓▓▓░░░░░░░░░░░░] 0/8 tasks (0%)

WEEK 2-3: Security & Testing
[░░░░░░░░░░░░░░░░░░░░] 0/6 tasks (0%)

WEEK 4-5: Features & Quality
[░░░░░░░░░░░░░░░░░░░░] 0/7 tasks (0%)

BACKLOG
[░░░░░░░░░░░░░░░░░░░░] 0/7 tasks (0%)

TOTAL: 0/28 tasks completed (0%)
```

---

## NOTES & BLOCKERS

**Date:** 2025-10-18

### Blockers
- [ ] Waiting for Redis instance setup
- [ ] Waiting for S3 bucket provisioning
- [ ] Waiting for SMTP credentials

### Questions
- [ ] Which email service to use?
- [ ] Should we use API versioning for breaking changes?
- [ ] Timeline for production deployment?

### Decisions Made
- [ ] [Date] Decided to use Zod for validation
- [ ] [Date] Decided to use Redis for rate limiting
- [ ] [Date] Decided to use S3 for file storage

---

**Last Updated:** 2025-10-18
**Next Review:** [Date]
**Owner:** [Name]
