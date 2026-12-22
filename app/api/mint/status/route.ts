import { json } from "@/lib/http";
import { mintPublicStatus } from "@/lib/mint";
import { platformFeeAddress, platformFeePercent } from "@/lib/fees";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const status = await mintPublicStatus(origin);
  return json({
    ...status,
    feeAddress: platformFeeAddress(),
    feePercent: platformFeePercent(),
  });
}
