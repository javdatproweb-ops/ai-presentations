import { NextResponse } from "next/server";
import { duplicateProjectById } from "@/server/db/repository";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const copy = await duplicateProjectById(id);

  if (!copy) {
    return NextResponse.json(
      { error: "Исходная презентация не найдена" },
      { status: 404 }
    );
  }

  return NextResponse.json({ project: copy }, { status: 201 });
}
