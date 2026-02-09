import { projectRepository } from "@/lib/repositories/project.repository";

export async function getAllProjects() {
  return projectRepository.findAll();
}
