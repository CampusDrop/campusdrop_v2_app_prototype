"use client";

import { DemoProvider } from "./DemoProvider";
import { ApiFoundationProvider } from "./ApiFoundationProvider";
import { PrototypeRouter } from "./PrototypeRouter";

export function PrototypeApp() {
  return <ApiFoundationProvider><DemoProvider><PrototypeRouter /></DemoProvider></ApiFoundationProvider>;
}
