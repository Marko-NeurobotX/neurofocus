"use client";

import { useEffect } from "react";
import { auth } from "@/data/auth";

/** Starts the one-time session check; renders nothing. */
export function AuthBoot() {
  useEffect(() => auth.boot(), []);
  return null;
}
