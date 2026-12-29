"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Sidebar, type SidebarProps } from "./Sidebar";

export function MobileNav({ items, currentPath }: Pick<SidebarProps, "items" | "currentPath">) {
  const [open, setOpen] = useState(false);

  // Đồng bộ với lg của Tailwind để bỏ khóa cuộn khi xoay ngang sang bố cục desktop.
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden"
        aria-label="Mở menu"
      >
        <Menu className="h-5 w-5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(20rem,90vw)] flex-col overflow-y-auto overscroll-contain bg-white pb-[env(safe-area-inset-bottom)] shadow-xl"
        >
          <div className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b px-4">
            <Dialog.Title className="font-semibold">Mekong Green AI</Dialog.Title>
            <Dialog.Close aria-label="Đóng menu" className="grid h-11 w-11 place-items-center rounded-lg hover:bg-slate-100">
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <Sidebar items={items} currentPath={currentPath} onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
