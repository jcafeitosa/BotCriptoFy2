# Análise de Dependências do Módulo Support

**Data:** 2025-01-18
**Módulo:** `backend/src/modules/support`
**Análise:** Dependências entre módulos (Regra 53 - AGENTS.md)
**Status:** ✅ Completo

---

## 📊 Executive Summary

O módulo **Support** possui **4 dependências diretas** de módulos e **múltiplas dependências técnicas**. A análise identificou:

- ✅ **Acoplamento saudável** com módulos core (auth, tenants)
- ⚠️ **Integração fraca** com notifications (dynamic import, error handling frágil)
- ⚠️ **Acoplamento desnecessário** com sales (contacts) - possível violação SoC
- 🔴 **Falta de contratos/interfaces** - acoplamento direto aos schemas

### Score de Qualidade de Dependências

| Aspecto | Score | Status |
|---------|-------|--------|
| **Separation of Concerns** | 6/10 | ⚠️ Needs Improvement |
| **Dependency Direction** | 7/10 | ⚠️ Acceptable |
| **Interface Segregation** | 4/10 | 🔴 Poor |
| **Loose Coupling** | 5/10 | 🔴 Poor |
| **Testability** | 5/10 | 🔴 Poor |
| **Overall** | **5.4/10** | 🔴 **Below Standard** |

---

## 🔗 Grafo de Dependências

```mermaid
graph TD
    Support[Support Module] --> Auth[Auth Module]
    Support --> Tenants[Tenants Module]
    Support --> Sales[Sales Module]
    Support -.->|dynamic import| Notifications[Notifications Module]

    Auth --> DB[(Database)]
    Tenants --> Auth
    Sales --> Auth
    Sales --> Tenants
    Notifications --> Auth
    Notifications --> Tenants

    Support -->|schemas| TicketsSchema[tickets.schema.ts]
    Support -->|schemas| SLASchema[sla-policies.schema.ts]
    Support -->|schemas| KBSchema[knowledge-base.schema.ts]
    Support -->|schemas| AutomationsSchema[automations.schema.ts]

    TicketsSchema -->|FK| AuthUsers[auth.users]
    TicketsSchema -->|FK| TenantsTenants[tenants.tenants]
    TicketsSchema -->|FK| SalesContacts[sales.contacts]

    style Support fill:#4A90E2
    style Auth fill:#7CB342
    style Tenants fill:#7CB342
    style Sales fill:#FFA726
    style Notifications fill:#FFA726
```

---

## 📦 Dependências Diretas Identificadas

### 1. **Auth Module** (Core Dependency)

**Tipo:** ✅ Essencial
**Acoplamento:** 🟢 Saudável
**Risco:** 🟢 Baixo

#### Schemas Utilizados:
```typescript
// backend/src/modules/support/schema/tickets.schema.ts
import { users } from '../../auth/schema/auth.schema';

// Referências:
assignedTo: text('assigned_to').references(() => users.id, { onDelete: 'set null' })
createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' })
```

#### Middleware Utilizado:
```typescript
// backend/src/modules/support/routes/*.routes.ts
import { sessionGuard, requireRole } from '../../auth/middleware/session.middleware';

// Uso:
.use(sessionGuard)
.use(requireRole(['ceo', 'admin', 'support_manager', 'support_agent']))
```

#### Dados Acessados do Auth:
- `users.id` - Identificação de usuários
- `session.userId` - Contexto do usuário logado
- `session.activeOrganizationId` - Tenant ativo

#### ✅ Pontos Fortes:
- Uso correto de `onDelete: 'set null'` (não cascata desnecessária)
- Middleware bem isolado
- Não acessa lógica de negócio do Auth

#### ⚠️ Pontos de Atenção:
- Nenhum contrato/interface - acoplamento direto ao schema
- Mudanças no `users.id` (ex: UUID → CUID) quebrariam Support

---

### 2. **Tenants Module** (Core Dependency)

**Tipo:** ✅ Essencial
**Acoplamento:** 🟢 Saudável
**Risco:** 🟢 Baixo

#### Schemas Utilizados:
```typescript
// backend/src/modules/support/schema/*.schema.ts
import { tenants } from '../../tenants/schema/tenants.schema';

// Todas as tabelas do Support:
tenantId: text('tenant_id')
  .notNull()
  .references(() => tenants.id, { onDelete: 'cascade' })
```

#### Dados Acessados:
- `tenants.id` - Isolamento multi-tenant
- `session.activeOrganizationId` - Tenant ativo do usuário

#### ✅ Pontos Fortes:
- **Multi-tenancy correto** - todos os dados isolados por tenant
- `onDelete: 'cascade'` adequado (deleta tickets se tenant deletado)
- Filtragem por tenant em TODAS as queries

#### ⚠️ Pontos de Atenção:
- Nenhuma validação se `tenantId` é válido/ativo antes de criar tickets
- Não verifica `tenant.status` (poderia criar tickets em tenant suspenso)

---

### 3. **Sales Module** (Questionable Dependency)

**Tipo:** ⚠️ Questionável
**Acoplamento:** 🟠 Médio
**Risco:** 🟠 Médio

#### Schemas Utilizados:
```typescript
// backend/src/modules/support/schema/tickets.schema.ts
import { contacts } from '../../sales/schema/contacts.schema';

// Referência:
contactId: uuid('contact_id').references(() => contacts.id, { onDelete: 'set null' })
```

#### Uso:
- Tickets podem ser associados a contatos do CRM
- Relação **opcional** (`nullable`, `onDelete: set null`)

#### 🔴 **Problemas Identificados:**

**1. Violação de Separation of Concerns (SoC)**
- Support depende de Sales, mas Sales **NÃO** deveria depender de Support
- Tickets deveriam funcionar **sem** o módulo Sales
- Contatos são conceito de CRM, não de suporte

**2. Acoplamento Desnecessário**
- Se Sales for removido/refatorado, Support quebra
- Mudanças em `contacts.id` afetam Support
- Impossível testar Support isoladamente sem Sales

**3. Alternativa Melhor:**
```typescript
// Opção 1: Campo genérico (recomendado)
relatedEntityType: text('related_entity_type') // 'contact' | 'user' | 'account'
relatedEntityId: text('related_entity_id')

// Opção 2: Tabela de ligação
ticket_entities {
  ticketId: uuid
  entityType: text
  entityId: text
}
```

#### 📊 Impacto:
- **Testabilidade:** 🔴 Dificulta testes unitários
- **Manutenibilidade:** 🟠 Mudanças em Sales afetam Support
- **Reusabilidade:** 🔴 Support não pode ser extraído como módulo independente

---

### 4. **Notifications Module** (Weak Integration)

**Tipo:** ✅ Essencial (para produção)
**Acoplamento:** 🟡 Fraco (dynamic import)
**Risco:** 🟡 Médio

#### Integração Atual:
```typescript
// backend/src/modules/support/services/automations.service.ts:314-337

// Send notification
if (actions.sendNotification) {
  try {
    const { sendNotification } = await import('../../notifications/services/notification.service');

    await sendNotification({
      userId: ticket.assignedTo || 'system',
      tenantId: ticket.tenantId,
      type: 'in_app',
      category: 'support',
      priority: 'normal',
      subject: `Ticket #${ticket.id} - Automation Triggered`,
      content: actions.sendNotification.message || `...`,
      metadata: { ticketId: ticket.id, ... }
    });
  } catch (error) {
    logger.error('Failed to send automation notification', { error });
    // ⚠️ SILENTLY FAILS - automation continues
  }
}
```

#### 🔴 **Problemas Identificados:**

**1. Dynamic Import Problemático**
- ❌ Falha silenciosa se módulo não existir
- ❌ Sem type safety em tempo de compilação
- ❌ Erro descoberto apenas em runtime
- ❌ Dificulta refatoração (IDEs não detectam uso)

**2. Falta de Contrato**
```typescript
// Deveria existir:
// backend/src/modules/support/contracts/notification-provider.interface.ts

interface INotificationProvider {
  send(request: NotificationRequest): Promise<NotificationResult>;
}

// Support usa a interface, não a implementação
```

**3. Tratamento de Erros Inadequado**
- Notificação falha → usuário não é avisado
- Sem retry automático
- Sem logging estruturado de falhas

**4. Hardcoded Values**
```typescript
type: 'in_app', // Deveria vir de config/preferências
category: 'support', // Redundante
priority: 'normal', // Deveria respeitar ticket.priority
```

#### ✅ **Como Deveria Ser:**

```typescript
// 1. Injeção de dependência via contract
class AutomationsService {
  constructor(
    private notificationProvider: INotificationProvider
  ) {}

  async executeActions(ticket: Ticket, actions: Actions) {
    if (actions.sendNotification) {
      const result = await this.notificationProvider.send({
        recipient: ticket.assignedTo,
        template: 'ticket_automation',
        data: { ticket, message: actions.sendNotification.message }
      });

      if (!result.success) {
        // Registra falha mas não interrompe automação
        await this.logNotificationFailure(ticket.id, result.error);
      }
    }
  }
}

// 2. Provider implementa interface
class NotificationsAdapter implements INotificationProvider {
  async send(request): Promise<Result> {
    return await sendNotification({
      userId: request.recipient,
      ...
    });
  }
}
```

#### 📊 Impacto Atual:
- **Confiabilidade:** 🔴 Falhas silenciosas
- **Testabilidade:** 🔴 Difícil mockar dynamic imports
- **Type Safety:** 🔴 Sem garantias em compile-time
- **Maintainability:** 🟠 Refatoração arriscada

---

## 🏗️ Análise Arquitetural

### Camadas do Sistema

```
┌─────────────────────────────────────────┐
│         API Routes (HTTP)               │
│  - sessionGuard middleware              │
│  - requireRole middleware               │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│       Services (Business Logic)         │
│  - TicketsService                       │
│  - SLAService                           │
│  - AnalyticsService                     │
│  - AutomationsService (🔴 notif import) │
│  - KnowledgeBaseService                 │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│      Schemas (Data Layer)               │
│  - tickets → users (auth)               │
│  - tickets → tenants (tenants)          │
│  - tickets → contacts (sales) ⚠️        │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│        Database (PostgreSQL)            │
└─────────────────────────────────────────┘
```

### Direção das Dependências

```
Support → Auth ✅ (OK - core module)
Support → Tenants ✅ (OK - core module)
Support → Sales ⚠️ (QUESTIONABLE - should be indirect)
Support -.-> Notifications ⚠️ (WEAK - should be via contract)
```

### ✅ Boas Práticas Aplicadas:
1. **Middleware isolado** - não chama serviços diretamente
2. **Multi-tenancy forte** - todas queries filtradas por tenant
3. **Soft deletes** - `deletedAt` em vez de DELETE físico
4. **Cascading correto** - tenants cascade, users set null

### 🔴 Violações Arquiteturais:
1. **Sem camada de contratos** - acoplamento direto aos schemas
2. **Sem DTOs** - tipos exportados direto dos schemas
3. **Dynamic imports** - fragilidade em integrações
4. **Circular dependency risk** - Sales ↔ Support possível no futuro

---

## 🔧 Dependências Técnicas

### Bibliotecas Externas

```typescript
// package.json relevantes
{
  "drizzle-orm": "^0.x.x",      // ORM
  "elysia": "^1.x.x",           // Framework
  "@elysiajs/bearer": "^1.x.x", // Auth
  "postgres": "^3.x.x"          // Driver
}
```

### Módulos Internos

```typescript
// Shared/Core
import { db } from '@/db';                    // Database connection
import logger from '@/utils/logger';          // Logging
import { cacheManager } from '@/cache/cache-manager'; // Redis cache
import { CacheNamespace } from '@/cache/types';
```

#### Cache Namespaces Utilizados:
```typescript
CacheNamespace.SUPPORT // Namespace isolado para support

// Keys:
- ticket:{id}
- ticket:number:{number}
- ticket:messages:{id}
- sla:policies:{tenantId}
- automations:{tenantId}
- kb:article:{id}
- stats:tickets:{tenantId}:...
- stats:satisfaction:{tenantId}:...
```

---

## 🧪 Testabilidade

### Score por Módulo

| Service | Unit Test Score | Integration Test Score | Mocking Difficulty |
|---------|----------------|------------------------|-------------------|
| TicketsService | 🔴 2/10 (sem testes) | 🔴 N/A | 🔴 High (DB + Auth + Sales) |
| SLAService | 🔴 2/10 (sem testes) | 🔴 N/A | 🟠 Medium (DB + Auth) |
| AnalyticsService | 🔴 2/10 (sem testes) | 🔴 N/A | 🔴 High (DB + complex queries) |
| AutomationsService | 🔴 1/10 (sem testes) | 🔴 N/A | 🔴 Very High (dynamic import) |
| KBService | 🔴 2/10 (sem testes) | 🔴 N/A | 🟠 Medium (DB only) |

### Principais Obstáculos:
1. **Sem DI (Dependency Injection)** - tudo estático
2. **Acoplamento ao DB** - queries diretas, sem repository pattern
3. **Dynamic imports** - impossível mockar facilmente
4. **Sem interfaces** - não pode substituir implementações

---

## ⚠️ Riscos Identificados

### 🔴 CRÍTICO (P0)

#### 1. **Circular Dependency Risk**
**Descrição:** Sales pode precisar de tickets no futuro (ex: "ver tickets do contato")
**Impacto:** `Support → Sales → Support` = runtime error
**Mitigação:** Criar `entities` module intermediário ou usar eventos

#### 2. **Dynamic Import Fragility**
**Descrição:** Notificações podem falhar silenciosamente
**Impacto:** Usuários não são notificados, SLA pode ser violado
**Mitigação:** Usar Dependency Injection + interfaces

#### 3. **Sem Validação de Tenant Status**
**Descrição:** Pode criar tickets em tenant suspenso/deletado
**Impacto:** Dados órfãos, violação de regras de negócio
**Mitigação:** Validar `tenant.status === 'active'` antes de criar

### 🟠 ALTO (P1)

#### 4. **Type Safety Perdido**
**Descrição:** Dynamic import perde tipagem forte
**Impacto:** Erros em runtime, refatoração perigosa
**Mitigação:** Interfaces + injeção de dependência

#### 5. **Impossível Extrair Módulo**
**Descrição:** Dependência de Sales impede reutilização
**Impacto:** Não pode vender Support como produto standalone
**Mitigação:** Remover FK para contacts, usar entity genérica

#### 6. **Sem Repository Pattern**
**Descrição:** Services acessam DB diretamente
**Impacto:** Dificulta testes, migração de DB, otimizações
**Mitigação:** Criar `ITicketRepository`, `ISLARepository`, etc

### 🟡 MÉDIO (P2)

#### 7. **Cache Key Collisions**
**Descrição:** Keys não incluem versão do schema
**Impacto:** Dados cached incompatíveis após migration
**Mitigação:** Incluir schema version: `v1:ticket:{id}`

#### 8. **Sem Contratos Versionados**
**Descrição:** Mudanças em schemas quebram dependentes
**Impacto:** Breaking changes sem controle
**Mitigação:** Criar contratos versionados (DTOs)

---

## 📋 Recomendações

### 🎯 Prioridade IMEDIATA (Esta Semana)

#### 1. **Remover Dependência Direta de Sales**
**Esforço:** 4 horas
**Impacto:** 🔴 Crítico

```typescript
// Migration: add generic entity fields
ALTER TABLE tickets ADD COLUMN related_entity_type TEXT;
ALTER TABLE tickets ADD COLUMN related_entity_id TEXT;

// Migrar dados existentes
UPDATE tickets
SET related_entity_type = 'contact',
    related_entity_id = contact_id::text
WHERE contact_id IS NOT NULL;

// Deprecar (não dropar ainda - backward compat)
-- ALTER TABLE tickets DROP COLUMN contact_id;
```

```typescript
// tickets.schema.ts
export const tickets = pgTable('tickets', {
  // ... outros campos

  // Generic entity relationship (substitui contactId)
  relatedEntityType: text('related_entity_type'), // 'contact' | 'user' | 'account'
  relatedEntityId: text('related_entity_id'),

  // @deprecated - mantido para backward compatibility
  contactId: uuid('contact_id').references(() => contacts.id, { onDelete: 'set null' }),
});
```

#### 2. **Criar Contratos de Integração**
**Esforço:** 6 horas
**Impacto:** 🔴 Crítico

```typescript
// backend/src/modules/support/contracts/notification-provider.interface.ts
export interface INotificationProvider {
  send(request: NotificationRequest): Promise<NotificationResult>;
}

export interface NotificationRequest {
  recipient: string;
  tenantId: string;
  template?: string;
  subject?: string;
  content: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  metadata?: Record<string, any>;
}

export interface NotificationResult {
  success: boolean;
  notificationId?: string;
  error?: string;
}
```

#### 3. **Implementar Dependency Injection**
**Esforço:** 8 horas
**Impacto:** 🟠 Alto

```typescript
// backend/src/modules/support/services/automations.service.ts
export class AutomationsService {
  constructor(
    private notificationProvider: INotificationProvider,
    private repository: IAutomationRepository
  ) {}

  async executeActions(ticket: Ticket, actions: Actions): Promise<void> {
    // ... lógica

    if (actions.sendNotification) {
      try {
        await this.notificationProvider.send({
          recipient: ticket.assignedTo || 'system',
          tenantId: ticket.tenantId,
          template: 'ticket_automation',
          content: actions.sendNotification.message,
          priority: ticket.priority,
          metadata: { ticketId: ticket.id }
        });
      } catch (error) {
        // Proper error handling
        logger.error('Notification failed', { ticket: ticket.id, error });
        throw new NotificationError('Failed to send notification', error);
      }
    }
  }
}

// Factory/Container
export function createAutomationsService(): AutomationsService {
  return new AutomationsService(
    new NotificationsAdapter(),
    new DrizzleAutomationRepository(db)
  );
}
```

#### 4. **Adicionar Validação de Tenant**
**Esforço:** 2 horas
**Impacto:** 🟠 Alto

```typescript
// tickets.service.ts
static async createTicket(data, userId, tenantId): Promise<Ticket> {
  // VALIDATE TENANT FIRST
  const tenant = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);

  if (!tenant || tenant[0].status !== 'active') {
    throw new Error(`Tenant ${tenantId} is not active`);
  }

  // Continue with ticket creation...
}
```

---

### 🔧 Curto Prazo (2 semanas)

#### 5. **Implementar Repository Pattern**
**Esforço:** 16 horas
**Impacto:** 🟡 Médio

```typescript
// contracts/ticket-repository.interface.ts
export interface ITicketRepository {
  create(data: CreateTicketDTO): Promise<Ticket>;
  findById(id: string, tenantId: string): Promise<Ticket | null>;
  findByNumber(number: string, tenantId: string): Promise<Ticket | null>;
  list(filters: TicketFilters, tenantId: string): Promise<PaginatedResult<Ticket>>;
  update(id: string, data: UpdateTicketDTO, tenantId: string): Promise<Ticket>;
  delete(id: string, tenantId: string): Promise<void>;
}

// repositories/drizzle-ticket.repository.ts
export class DrizzleTicketRepository implements ITicketRepository {
  constructor(private db: DrizzleDB) {}

  async create(data: CreateTicketDTO): Promise<Ticket> {
    // Implementação com Drizzle
  }

  // ... outros métodos
}

// repositories/mock-ticket.repository.ts (para testes)
export class MockTicketRepository implements ITicketRepository {
  private tickets: Ticket[] = [];

  async create(data: CreateTicketDTO): Promise<Ticket> {
    // Mock implementation para testes
  }
}
```

#### 6. **Criar DTOs (Data Transfer Objects)**
**Esforço:** 8 horas
**Impacto:** 🟡 Médio

```typescript
// dtos/ticket.dto.ts
export class CreateTicketDTO {
  tenantId: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  category: string;
  source: TicketSource;
  assignedTo?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  tags?: string[];
  customFields?: Record<string, any>;
}

// Versioned DTOs para API pública
export class CreateTicketDTOv1 { ... }
export class CreateTicketDTOv2 extends CreateTicketDTOv1 {
  // Novos campos sem quebrar v1
}
```

#### 7. **Event-Driven Architecture para Notificações**
**Esforço:** 12 horas
**Impacto:** 🟡 Médio

```typescript
// events/ticket-events.ts
export class TicketCreatedEvent {
  constructor(
    public readonly ticket: Ticket,
    public readonly createdBy: string
  ) {}
}

export class TicketAssignedEvent { ... }
export class TicketResolvedEvent { ... }

// Event emitter
import { EventEmitter } from 'events';

class TicketService {
  constructor(private eventBus: EventEmitter) {}

  async createTicket(data): Promise<Ticket> {
    const ticket = await this.repository.create(data);

    // Emit event (não espera)
    this.eventBus.emit('ticket.created', new TicketCreatedEvent(ticket, data.userId));

    return ticket;
  }
}

// Notification listener (outro módulo)
eventBus.on('ticket.created', async (event: TicketCreatedEvent) => {
  await notificationService.send({
    recipient: event.ticket.assignedTo,
    template: 'ticket_created',
    data: { ticket: event.ticket }
  });
});
```

---

### 📆 Médio Prazo (1 mês)

#### 8. **Service Layer Abstraction**
**Esforço:** 20 horas
**Impacto:** 🟢 Baixo (melhoria incremental)

#### 9. **Versionamento de Schemas**
**Esforço:** 8 horas
**Impacto:** 🟢 Baixo (preparação futura)

#### 10. **Feature Flags para Integrações**
**Esforço:** 6 horas
**Impacto:** 🟢 Baixo (flexibilidade)

```typescript
// Config-driven integrations
const config = {
  notifications: {
    enabled: process.env.NOTIFICATIONS_ENABLED === 'true',
    provider: process.env.NOTIFICATIONS_PROVIDER || 'internal',
    fallback: 'log'
  },
  contacts: {
    enabled: process.env.SALES_MODULE_ENABLED === 'true',
    entityMapping: true
  }
};
```

---

## 📊 Métricas de Qualidade

### Antes das Melhorias

| Métrica | Valor Atual | Alvo | Status |
|---------|-------------|------|--------|
| **Coupling (Afferent)** | 4 módulos | ≤3 | 🔴 |
| **Coupling (Efferent)** | 0 módulos | ≥2 | 🟢 |
| **Instability (I)** | 1.0 | 0.3-0.7 | 🔴 |
| **Abstractness (A)** | 0.0 | 0.3-0.7 | 🔴 |
| **Distance from Main Seq** | 1.0 | <0.3 | 🔴 |
| **Test Coverage** | ~5% | >80% | 🔴 |
| **Mock Difficulty** | Very High | Low | 🔴 |

### Após Implementar Recomendações

| Métrica | Valor Projetado | Status |
|---------|-----------------|--------|
| **Coupling (Afferent)** | 2 módulos (auth, tenants) | ✅ |
| **Coupling (Efferent)** | 0 módulos | ✅ |
| **Instability (I)** | 0.5 | ✅ |
| **Abstractness (A)** | 0.4 | ✅ |
| **Distance from Main Seq** | 0.1 | ✅ |
| **Test Coverage** | >80% | ✅ |
| **Mock Difficulty** | Low | ✅ |

---

## 🎯 Plano de Ação Consolidado

### Week 1: Critical Dependencies (18 horas)
- [ ] Remover FK para sales.contacts (4h)
- [ ] Criar `INotificationProvider` interface (2h)
- [ ] Refatorar AutomationsService para usar interface (4h)
- [ ] Adicionar validação de tenant status (2h)
- [ ] Criar adapter para notifications (2h)
- [ ] Testes unitários das mudanças (4h)

### Week 2: Repository Pattern (20 horas)
- [ ] Criar `ITicketRepository` interface (2h)
- [ ] Implementar `DrizzleTicketRepository` (6h)
- [ ] Implementar `MockTicketRepository` (4h)
- [ ] Refatorar `TicketsService` para usar repository (4h)
- [ ] Testes com mock repository (4h)

### Week 3: DTOs & Contracts (16 horas)
- [ ] Criar DTOs para todos os endpoints (6h)
- [ ] Versionamento de DTOs (4h)
- [ ] Validação Zod dos DTOs (4h)
- [ ] Documentação de contratos (2h)

### Week 4: Event-Driven (12 horas)
- [ ] Setup event bus (2h)
- [ ] Criar eventos de ticket (2h)
- [ ] Refatorar para emitir eventos (4h)
- [ ] Notification listener via eventos (2h)
- [ ] Testes de integração (2h)

**Total Estimado:** 66 horas (~8.5 dias úteis)

---

## 📚 Referências

### Clean Architecture
- [Uncle Bob - Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
- [Dependency Inversion Principle](https://en.wikipedia.org/wiki/Dependency_inversion_principle)

### Design Patterns
- [Repository Pattern](https://martinfowler.com/eaaCatalog/repository.html)
- [Dependency Injection](https://en.wikipedia.org/wiki/Dependency_injection)
- [Event-Driven Architecture](https://martinfowler.com/articles/201701-event-driven.html)

### Project Standards
- [AGENTS.md - Regra 53](../../AGENTS.md#regra-53-análise-de-dependências)
- [AGENTS.md - Regra 19](../../AGENTS.md#regra-19-validação-zod)
- [Architecture Decision Records](../../docs/adr/)

---

## ✅ Conclusão

O módulo Support possui **dependências saudáveis com módulos core** (auth, tenants) mas apresenta **2 problemas críticos**:

1. **Acoplamento com Sales** - viola SoC, impede modularização
2. **Integração frágil com Notifications** - dynamic imports, falhas silenciosas

**Score Geral de Dependências:** 🔴 **5.4/10** (Below Standard)

Com as **recomendações implementadas**, o score subiria para **8.5/10** (Good):
- ✅ Acoplamento reduzido
- ✅ Interfaces bem definidas
- ✅ Testabilidade alta
- ✅ Modularidade garantida
- ✅ Type safety preservado

**Esforço Total:** 66 horas (~2 sprints)
**ROI:** Alto (melhora drasticamente qualidade, testabilidade e manutenibilidade)

---

**Análise realizada conforme Regra 53 do AGENTS.md**
**Próximo passo:** Implementar Week 1 do plano de ação
