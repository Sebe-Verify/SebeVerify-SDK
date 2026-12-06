import { VerifyPageClient } from "@/components/verification/verify-page-client"
import { buildVerifyPageUrls } from "@/lib/verify-urls"
import { getInitialMobileFlow } from "@/lib/mobile-detect"

type SearchParams = {
  session?: string
  returnUrl?: string
  return_url?: string
  projectId?: string
  clientToken?: string
  documentType?: string
}

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const initialMobileFlow = await getInitialMobileFlow()

  const { qrCodeImageUrl, verifyPageUrl } = await buildVerifyPageUrls({
    sessionId: params.session,
    returnUrl: params.returnUrl || params.return_url,
    projectId: params.projectId,
    clientToken: params.clientToken,
    documentType: params.documentType,
  })

  return (
    <VerifyPageClient
      initialMobileFlow={initialMobileFlow}
      qrCodeImageUrl={qrCodeImageUrl}
      verifyPageUrl={verifyPageUrl}
    />
  )
}