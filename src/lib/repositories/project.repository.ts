import { eq } from "drizzle-orm";
import { db } from "@/lib/core/db";
import { type NewProject, type Project, projects } from "@/lib/core/db/schema";
import { AbstractBaseRepository } from "./base.repository";

export class ProjectRepository extends AbstractBaseRepository<Project, NewProject> {
  protected getTable() {
    return projects;
  }
  protected getIdColumn() {
    return projects.id;
  }

  async findByName(name: string) {
    const [result] = await db.select().from(projects).where(eq(projects.name, name)).limit(1);
    return result ?? null;
  }

  async upsert(data: NewProject): Promise<Project> {
    const [result] = await db
      .insert(projects)
      .values(data)
      .onConflictDoUpdate({
        target: projects.name,
        set: {
          basePath: data.basePath,
          fileExtensions: data.fileExtensions,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }
}

export const projectRepository = new ProjectRepository();
