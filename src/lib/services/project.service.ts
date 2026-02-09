import { projectRepository } from "@/lib/repositories/project.repository";

export function getAllProjects() {
  return projectRepository.findAll();
}
