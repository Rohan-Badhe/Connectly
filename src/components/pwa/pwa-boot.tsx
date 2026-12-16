"use client";

import { useEffect } from "react";

import { initPwa } from "@/lib/pwa";

/** Registers the service worker and listens for the install prompt. */
export function PwaBoot() {
  useEffect(() => {
    initPwa();
  }, []);

  return null;
}
