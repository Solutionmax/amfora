import { create } from "zustand";

import { dismissUpdateNotice, getUpdateStatus, type UpdateStatus } from "@/http/endpoints/update";

interface UpdateStatusStore {
  status: UpdateStatus | null;
  /** Corner notices closed in this tab. Every status read leaves them out, unless the server refused to close one. */
  closed: string[];
  /** Reads the update status once for everyone who asks at the same moment. `refresh` asks the update host again. */
  load: (refresh?: boolean) => Promise<UpdateStatus>;
  /**
   * Closes a corner notice: gone at once, and kept closed on the server. When the server refuses,
   * the notice comes back and the error is thrown for the caller to tell.
   */
  dismiss: (dismissId: string) => Promise<void>;
}

let inFlight: Promise<UpdateStatus> | null = null;

const withoutClosed = (status: UpdateStatus, closed: readonly string[]): UpdateStatus =>
  status.notices && closed.length > 0
    ? {
        ...status,
        notices: status.notices.filter((notice) => notice.dismissId === null || !closed.includes(notice.dismissId)),
      }
    : status;

/** The update status, shared by the Settings line, the notice in the menu and the corner. Administrators only. */
export const useUpdateStatus = create<UpdateStatusStore>((set, get) => ({
  status: null,
  closed: [],
  load: (refresh = false) => {
    if (inFlight && !refresh) return inFlight;

    const request = getUpdateStatus(refresh)
      .then((response) => {
        // A read that was on its way while a notice was closed must not bring it back.
        const status = withoutClosed(response.data, get().closed);
        set({ status });
        return status;
      })
      .finally(() => {
        if (inFlight === request) inFlight = null;
      });
    inFlight = request;

    return request;
  },
  dismiss: async (dismissId) => {
    set(({ status, closed }) => ({
      closed: closed.includes(dismissId) ? closed : [...closed, dismissId],
      status: status && withoutClosed(status, [dismissId]),
    }));

    try {
      await dismissUpdateNotice(dismissId);
    } catch (error) {
      set(({ closed }) => ({ closed: closed.filter((id) => id !== dismissId) }));
      // The server still shows it, so the next read brings it back.
      get()
        .load()
        .catch(() => undefined);
      throw error;
    }
  },
}));
