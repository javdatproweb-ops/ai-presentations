import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F6F4] px-4 text-center text-[#141413]">
      <span className="rounded-md border border-[#E3E2DD] bg-white px-2.5 py-1 text-[12px] font-medium text-[#5F5E5A]">
        404
      </span>
      <h1 className="mt-4 text-[22px] font-semibold tracking-tight">
        Презентация не найдена
      </h1>
      <p className="mt-1.5 max-w-md text-[14px] text-[#5F5E5A]">
        Возможно, проект был удалён из локального хранилища или ссылка устарела.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-lg bg-[#141413] px-4 py-2 text-[13px] font-medium text-white transition hover:bg-zinc-800"
      >
        Вернуться к списку проектов
      </Link>
    </div>
  );
}
