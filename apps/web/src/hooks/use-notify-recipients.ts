import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { notifyRecipients } from "@/http/endpoints";
import { notSentTo } from "@/lib/notify-result";

interface NotifyTexts {
  /** The recipients to mail. Left out: all of them. */
  emails?: string[];
  success: string;
  error: string;
}

/** Mails the share link and says how it went. Resolves true when at least one mail went out. */
export function useNotifyRecipients() {
  const t = useTranslations();

  return async (shareId: string, { emails, success, error }: NotifyTexts): Promise<boolean> => {
    const loadingToast = toast.loading(t("recipientSelector.sendingNotifications"));
    try {
      const { data } = await notifyRecipients(shareId, { emails });
      const missed = notSentTo(data);
      if (missed) toast.warning(t("recipientSelector.notifyPartly", missed));
      else toast.success(success);
      return true;
    } catch {
      toast.error(error);
      return false;
    } finally {
      toast.dismiss(loadingToast);
    }
  };
}
