"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { parseAndSaveProtocol } from "@/lib/api";

export interface ActionResult {
  success: boolean;
  slug?: string;
  error?: string;
}

export async function ingestProtocolAction(
  tenantSlug: string,
  prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawText = formData.get("rawText") as string;

  if (!rawText || rawText.trim().length < 15) {
    return {
      success: false,
      error: "Please provide clinical notes or discharge summary with at least 15 characters.",
    };
  }

  try {
    const createdProtocol = await parseAndSaveProtocol(tenantSlug, rawText.trim());

    // On-demand Next.js cache revalidation
    revalidatePath(`/clinics/${tenantSlug}`);
    revalidatePath(`/clinics/${tenantSlug}/protocols/${createdProtocol.slug}`);
    revalidatePath("/");
    revalidateTag(`protocols-${tenantSlug}`);

    return {
      success: true,
      slug: createdProtocol.slug,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || "Failed to process clinical protocol. Please check backend connection.",
    };
  }
}

export async function revalidateProtocolCachesAction(
  tenantSlug: string,
  protocolSlug: string
): Promise<void> {
  revalidatePath(`/clinics/${tenantSlug}`);
  revalidatePath(`/clinics/${tenantSlug}/protocols/${protocolSlug}`);
  revalidatePath("/");
  revalidateTag(`protocols-${tenantSlug}`);
}
