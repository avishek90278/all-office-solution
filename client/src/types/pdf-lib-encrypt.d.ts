declare module "pdf-lib-encrypt" {
  import type * as pdfLib from "pdf-lib";

  export interface LockOptions {
    algo?: "aes256" | "rc4";
    permissions?: number;
    ownerPassword?: string;
  }

  export function configure(pdfLibModule: typeof pdfLib): void;
  export function lock(
    bytes: Uint8Array,
    password: string,
    opts?: LockOptions
  ): Promise<Uint8Array>;
  export function unlockInPlace(
    pdfDoc: pdfLib.PDFDocument,
    password: string
  ): Promise<boolean>;
}
