import { buildChatStream, extractUserQuery } from "@/lib/services/chat.service";

export async function POST(request: Request) {
  const { messages, projectIds } = await request.json();

  const userQuery = extractUserQuery(messages);
  if (!userQuery) {
    return new Response("No valid user message found", { status: 400 });
  }

  const { result, sources } = await buildChatStream(messages, projectIds);

  return result.toUIMessageStreamResponse({
    headers: {
      "X-Sources": JSON.stringify(sources),
    },
  });
}
