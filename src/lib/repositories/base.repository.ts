import { eq, count as sqlCount } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/lib/core/db";
import { Optional } from "@/lib/core/types/optional";

export abstract class AbstractBaseRepository<
  Entity extends Record<string, unknown>,
  NewEntity extends Record<string, unknown> = Partial<Entity>,
  ID = number,
> {
  protected abstract getTable(): PgTable;
  protected abstract getIdColumn(): PgColumn;

  async save(entity: NewEntity): Promise<Entity> {
    const [saved] = await db
      .insert(this.getTable())
      .values(entity as Record<string, unknown>)
      .returning();
    return saved as Entity;
  }

  async saveAll(entities: NewEntity[]): Promise<Entity[]> {
    if (entities.length === 0) return [];
    const saved = await db
      .insert(this.getTable())
      .values(entities as Record<string, unknown>[])
      .returning();
    return saved as Entity[];
  }

  async findById(id: ID): Promise<Optional<Entity>> {
    const [result] = await db
      .select()
      .from(this.getTable())
      .where(eq(this.getIdColumn(), id))
      .limit(1);
    return Optional.of(result as Entity);
  }

  async existsById(id: ID): Promise<boolean> {
    return (await this.findById(id)).hasValue;
  }

  async findAll(): Promise<Entity[]> {
    const results = await db.select().from(this.getTable());
    return results as Entity[];
  }

  async count(): Promise<number> {
    const result = await db.select({ count: sqlCount() }).from(this.getTable());
    return Number(result[0]?.count ?? 0);
  }

  async deleteById(id: ID): Promise<void> {
    await db.delete(this.getTable()).where(eq(this.getIdColumn(), id));
  }

  async delete(entity: Entity & { id: ID }): Promise<void> {
    await this.deleteById(entity.id);
  }
}
