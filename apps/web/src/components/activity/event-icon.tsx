import {
  IconAlertTriangle,
  IconClockHour4,
  IconDatabase,
  IconDownload,
  IconEraser,
  IconEye,
  IconFlame,
  IconInbox,
  IconKey,
  IconLockOff,
  IconLogin2,
  IconPoint,
  IconShare,
  IconShieldX,
  IconTrash,
  IconUsersGroup,
  type Icon,
} from "@tabler/icons-react";

const ICONS: Record<string, Icon> = {
  "share.created": IconShare,
  "share.deleted": IconTrash,
  "share.opened": IconEye,
  "share.downloaded": IconDownload,
  "share.password_failed": IconAlertTriangle,
  "share.expiring": IconClockHour4,
  "receive.created": IconInbox,
  "receive.deleted": IconTrash,
  "receive.files_received": IconInbox,
  "receive.expiring": IconClockHour4,
  "secret.created": IconKey,
  "secret.deleted": IconTrash,
  "secret.opened": IconKey,
  "secret.destroyed": IconFlame,
  "account.signed_in": IconLogin2,
  "account.sign_in_failed": IconAlertTriangle,
  "account.two_factor_reset": IconLockOff,
  "account.group_added": IconUsersGroup,
  "account.group_removed": IconUsersGroup,
  "account.storage_almost_full": IconDatabase,
  "file.infected": IconShieldX,
  "activity.cleared": IconEraser,
};

/** The grey icon in front of an event: one quiet shape per kind of thing that happened. */
export function EventIcon({ action, className }: { action: string; className?: string }) {
  const Shape = ICONS[action] ?? IconPoint;
  return <Shape className={className} stroke={1.8} aria-hidden="true" />;
}
