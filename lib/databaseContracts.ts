// ---------------------------------------------------------------------------
// Error Classes & Types
// ---------------------------------------------------------------------------

export type DatabaseRole = 'anon' | 'authenticated' | 'service_role';

export class RLSPolicyViolationError extends Error {
  constructor(message = 'Row-Level Security (RLS) policy violation.') {
    super(message);
    this.name = 'RLSPolicyViolationError';
  }
}

export class VaultAccessViolationError extends Error {
  constructor(message = 'Access to private vault tables is forbidden.') {
    super(message);
    this.name = 'VaultAccessViolationError';
  }
}

export class RpcExecutionError extends Error {
  constructor(message = 'RPC execution failed.') {
    super(message);
    this.name = 'RpcExecutionError';
  }
}

export interface ClientContext {
  role: DatabaseRole;
  userId?: string;
}

export interface DbUser {
  id: string;
  email: string;
  points: number;
  role: string;
  expansion_tier?: number;
  unlocked_slots?: number;
  expansion_tokens?: number;
}

export interface DbPost {
  id: string;
  user_id: string;
  light_img_url: string;
  dark_img_url: string;
  obfuscated_location_hash?: string;
  cheer_count: number;
  claimed_by_user_id?: string | null;
}

export interface DbPostLocationVault {
  post_id: string;
  exact_lat: number;
  exact_lng: number;
  postcard_pin: string;
}

export interface DbTransaction {
  id: string;
  user_id: string;
  amount: number;
  transaction_type: string;
  description: string;
  created_at: string;
}

export interface DbCheer {
  id: string;
  post_id: string;
  user_id: string;
  created_at: string;
}

export interface DbPorchItem {
  id: string;
  recipient_id: string;
  sender_id: string;
  sender_name: string;
  item_type: string;
  message: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Database Contract Harness
// ---------------------------------------------------------------------------

export class DatabaseContractHarness {
  public users = new Map<string, DbUser>();
  public posts = new Map<string, DbPost>();
  public vaultLocations = new Map<string, DbPostLocationVault>();
  public transactions: DbTransaction[] = [];
  public cheers: DbCheer[] = [];
  public porchItems: DbPorchItem[] = [];

  public seedUser(user: DbUser): void {
    this.users.set(user.id, { ...user });
  }

  public seedPost(post: DbPost): void {
    this.posts.set(post.id, { ...post });
  }

  public seedVaultLocation(location: DbPostLocationVault): void {
    this.vaultLocations.set(location.post_id, { ...location });
  }

  public seedPorchItem(item: DbPorchItem): void {
    this.porchItems.push({ ...item });
  }

  public getUser(userId: string): DbUser | null {
    return this.users.get(userId) ?? null;
  }

  public getTransactions(userId: string): DbTransaction[] {
    return this.transactions.filter((t) => t.user_id === userId);
  }

  public getPorchItems(recipientId?: string): DbPorchItem[] {
    if (recipientId) {
      return this.porchItems.filter((i) => i.recipient_id === recipientId);
    }
    return [...this.porchItems];
  }

  public createClient(ctx: ClientContext) {
    return {
      from: (table: string) => {
        return new MockQueryBuilder(this, table, ctx);
      },
      rpc: async (
        procedure: string,
        params: Record<string, unknown>
      ): Promise<Record<string, unknown> | number> => {
        return this.executeRpc(procedure, params, ctx);
      },
    };
  }

  private async executeRpc(
    procedure: string,
    params: Record<string, unknown>,
    ctx: ClientContext
  ): Promise<Record<string, unknown> | number> {
    if (ctx.role === 'anon') {
      throw new RpcExecutionError('Authentication required for RPC stored procedures.');
    }

    if (procedure === 'cheer_post') {
      const postId = params.p_post_id as string;
      const userId = (params.p_user_id as string) || ctx.userId;

      const post = this.posts.get(postId);
      if (!post) {
        throw new RpcExecutionError(`Post ${postId} not found.`);
      }

      if (post.user_id === userId) {
        throw new RpcExecutionError('You cannot cheer your own post.');
      }

      const alreadyCheered = this.cheers.some((c) => c.post_id === postId && c.user_id === userId);
      if (alreadyCheered) {
        throw new RpcExecutionError('Unique constraint violation: Already cheered this post.');
      }

      this.cheers.push({
        id: `cheer_${Date.now()}`,
        post_id: postId,
        user_id: userId!,
        created_at: new Date().toISOString(),
      });

      post.cheer_count += 1;

      const author = this.users.get(post.user_id);
      if (author) {
        author.points += 1;
      }

      const cheeringUser = this.users.get(userId!);
      if (cheeringUser) {
        cheeringUser.points += 1;
      }

      return {
        personal_points: cheeringUser?.points ?? 1,
        groups_updated: 0,
      };
    }

    if (procedure === 'record_transaction') {
      const userId = (params.p_user_id as string) || ctx.userId!;
      const amount = params.p_amount as number;
      const pType = (params.p_type as string) || 'generic';
      const description = (params.p_description as string) || '';

      const user = this.users.get(userId);
      if (!user) {
        throw new RpcExecutionError(`User ${userId} not found.`);
      }

      if (amount < 0 && user.points + amount < 0) {
        throw new RpcExecutionError('Insufficient points to complete transaction.');
      }

      user.points += amount;
      this.transactions.push({
        id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        user_id: userId,
        amount,
        transaction_type: pType,
        description,
        created_at: new Date().toISOString(),
      });

      return user.points;
    }

    if (procedure === 'send_porch_gift_atomic') {
      const senderId = (params.p_sender_id as string) || ctx.userId;
      const recipientId = params.p_recipient_id as string;
      const itemType = (params.p_item_type as string) || 'tea';
      const message = (params.p_message as string) || '';
      const createdAt = (params.p_created_at as string) || new Date().toISOString();
      const senderName = (params.p_sender_name as string) || 'A Neighbor';

      if (!senderId || !recipientId) {
        throw new RpcExecutionError('Sender and recipient IDs are required.');
      }

      if (ctx.role === 'authenticated' && ctx.userId && senderId !== ctx.userId) {
        throw new RpcExecutionError('Cannot send porch gift on behalf of another user.');
      }

      if (senderId === recipientId) {
        throw new RpcExecutionError('You cannot send a porch gift to yourself.');
      }

      const sender = this.users.get(senderId);
      if (!sender) {
        throw new RpcExecutionError(`Sender ${senderId} not found.`);
      }

      // 1. Insert the gift into porch_items
      const item: DbPorchItem = {
        id: `porch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        recipient_id: recipientId,
        sender_id: senderId,
        sender_name: senderName,
        item_type: itemType,
        message,
        created_at: createdAt,
      };
      this.porchItems.unshift(item);

      // 2. Count gifts sent today by this sender (UTC day boundary)
      const giftDate = new Date(createdAt);
      const startOfDay = new Date(Date.UTC(giftDate.getUTCFullYear(), giftDate.getUTCMonth(), giftDate.getUTCDate()));
      const giftsToday = this.porchItems.filter((p) => {
        if (p.sender_id !== senderId) return false;
        const pDate = new Date(p.created_at);
        return pDate >= startOfDay;
      }).length;

      // 3. Award +2 warmth points only on first gift of the day
      let awarded = false;
      if (giftsToday === 1) {
        sender.points += 2;
        awarded = true;
      }

      return {
        awarded,
        new_points: sender.points,
        gifts_today: giftsToday,
      };
    }

    if (procedure === 'unlock_shell_slot') {
      const userId = params.p_user_id as string;
      if (ctx.role === 'authenticated' && ctx.userId && userId !== ctx.userId) {
        return { success: false, unlocked_slots: null, expansion_tokens: null, error_message: 'Unauthorized' };
      }
      const user = this.users.get(userId);
      if (!user) {
        return { success: false, unlocked_slots: null, expansion_tokens: null, error_message: 'User not found' };
      }
      const tier = user.expansion_tier ?? 1;
      const tierSlots = tier >= 3 ? 4 : tier === 2 ? 2 : 1;
      const effectiveSlots = Math.max(user.unlocked_slots ?? 1, tierSlots);
      const currentTokens = user.expansion_tokens ?? 0;
      if (effectiveSlots >= 4) {
        return { success: false, unlocked_slots: effectiveSlots, expansion_tokens: currentTokens, error_message: 'All 4 room slots are already unlocked.' };
      }
      if (currentTokens < 1) {
        return { success: false, unlocked_slots: effectiveSlots, expansion_tokens: currentTokens, error_message: 'You need at least 1 Expansion Token to unlock a new room.' };
      }
      user.unlocked_slots = Math.min(4, effectiveSlots + 1);
      user.expansion_tokens = currentTokens - 1;
      const nextTier = user.unlocked_slots >= 4 ? 3 : user.unlocked_slots >= 2 ? 2 : 1;
      user.expansion_tier = Math.max(tier, nextTier);
      return { success: true, unlocked_slots: user.unlocked_slots, expansion_tokens: user.expansion_tokens, error_message: null };
    }

    throw new RpcExecutionError(`Unknown RPC procedure: ${procedure}`);
  }
}

// ---------------------------------------------------------------------------
// Mock Chainable Query Builder (PromiseLike)
// ---------------------------------------------------------------------------

type OperationType = 'select' | 'insert' | 'update' | 'delete';

export class MockQueryBuilder implements PromiseLike<unknown> {
  private filters: { col: string; val: unknown }[] = [];
  private op: OperationType = 'select';
  private mutateData: Record<string, unknown> | null = null;
  private selectColumns = '*';

  constructor(
    private harness: DatabaseContractHarness,
    private table: string,
    private ctx: ClientContext
  ) {}

  public select(columns = '*'): this {
    this.op = 'select';
    this.selectColumns = columns;
    return this;
  }

  public insert(data: Record<string, unknown>): this {
    this.op = 'insert';
    this.mutateData = data;
    return this;
  }

  public update(data: Record<string, unknown>): this {
    this.op = 'update';
    this.mutateData = data;
    return this;
  }

  public eq(col: string, val: unknown): this {
    this.filters.push({ col, val });
    return this;
  }

  public async execute(): Promise<unknown> {
    if (this.op === 'select') {
      if (this.table === 'post_locations') {
        if (this.ctx.role !== 'service_role') {
          throw new VaultAccessViolationError('Vault table post_locations is protected.');
        }
        const records = Array.from(this.harness.vaultLocations.values());
        return this.applyFilters(records);
      }

      if (this.table === 'posts') {
        const records = Array.from(this.harness.posts.values());
        return this.applyFilters(records);
      }

      if (this.table === 'users') {
        const records = Array.from(this.harness.users.values());
        return this.applyFilters(records);
      }

      if (this.table === 'porch_items') {
        if (this.ctx.role === 'anon') {
          throw new RLSPolicyViolationError('Anon role cannot read porch items.');
        }
        let records = Array.from(this.harness.porchItems);
        if (this.ctx.role === 'authenticated' && this.ctx.userId) {
          records = records.filter(
            (r) => r.recipient_id === this.ctx.userId || r.sender_id === this.ctx.userId
          );
        }
        return this.applyFilters(records);
      }

      return [];
    }

    if (this.op === 'insert') {
      if (this.ctx.role === 'anon') {
        throw new RLSPolicyViolationError('Anon role cannot insert into tables.');
      }
      if (this.table === 'post_locations' && this.ctx.role !== 'service_role') {
        throw new VaultAccessViolationError('Direct insert into vault table forbidden.');
      }
      if (this.table === 'posts' && this.mutateData) {
        const post = this.mutateData as unknown as DbPost;
        this.harness.posts.set(post.id, post);
        return { success: true };
      }
      if (this.table === 'porch_items' && this.mutateData) {
        const item = this.mutateData as unknown as DbPorchItem;
        if (this.ctx.role === 'authenticated' && this.ctx.userId && item.sender_id !== this.ctx.userId) {
          throw new RLSPolicyViolationError('Cannot insert porch item for another sender.');
        }
        this.harness.porchItems.push(item);
        return { success: true };
      }
      return { success: true };
    }

    if (this.op === 'update') {
      if (this.ctx.role === 'anon') {
        throw new RLSPolicyViolationError('Anon role cannot update tables.');
      }
      if (this.table === 'post_locations') {
        if (this.ctx.role !== 'service_role') {
          throw new VaultAccessViolationError('Direct mutation of vault table forbidden.');
        }
        const postId = this.filters.find((f) => f.col === 'post_id')?.val as string;
        if (postId) {
          const item = this.harness.vaultLocations.get(postId);
          if (item && this.mutateData) {
            Object.assign(item, this.mutateData);
          }
        }
        return { success: true };
      }

      if (this.table === 'posts') {
        const postId = this.filters.find((f) => f.col === 'id')?.val as string;
        const post = this.harness.posts.get(postId);
        if (!post) {
          throw new Error('Post not found');
        }

        if (this.ctx.role === 'authenticated' && post.user_id !== this.ctx.userId) {
          throw new RLSPolicyViolationError('Users can only update their own posts.');
        }

        if (this.mutateData) {
          Object.assign(post, this.mutateData);
        }
        return { success: true };
      }
      return { success: true };
    }

    return null;
  }

  public then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private applyFilters<T>(items: T[]): T[] {
    return items.filter((item) => {
      const record = item as Record<string, unknown>;
      return this.filters.every((filter) => record[filter.col] === filter.val);
    });
  }
}
