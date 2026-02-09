import { getAllProjects } from "@/lib/services/project.service";

export async function GET() {
  const projects = await getAllProjects();
  return Response.json(projects);
}
