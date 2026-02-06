import { projectRepository } from "@/lib/repositories/project.repository";

export async function GET() {
  const projects = await projectRepository.findAll();
  return Response.json(projects);
}
