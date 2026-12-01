import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Kbd } from "@astryxdesign/core/Kbd"
import { MoreMenu } from "@astryxdesign/core/MoreMenu"
import { Toolbar } from "@astryxdesign/core/Toolbar"
import { useLingui } from "@lingui/react"
import { useState, type Ref } from "react"
import { RefreshIcon } from "./ReaderToolbar"

export type MarkReadAvailability = "hidden" | "disabled" | "enabled"

export interface QueueSubscriptionActions {
  onEditSubscription?: () => void
  subscriptionMenuRef?: Ref<HTMLButtonElement>
  subscriptionRefresh?: { label: string; onRefresh: () => Promise<void>; isDisabled: boolean }
}

interface QueueToolbarProps extends QueueSubscriptionActions {
  sourceLabel: string
  entryCount: number
  isArticleOpen: boolean
  showMenu: boolean
  isCompact: boolean
  markReadAvailability: MarkReadAvailability
  isMarkingRead: boolean
  onOpenSources: () => void
  onReload: () => Promise<void>
  onNextUnreadSource: () => Promise<void>
  onPreviousUnreadSource: () => Promise<void>
  onRequestMarkRead: () => void
}

export function QueueToolbar(props: QueueToolbarProps) {
  const { i18n } = useLingui()
  const [showShortcuts, setShowShortcuts] = useState(false)
  const SourceHeading = props.isArticleOpen ? "h2" : "h1"
  const markReadItem = props.markReadAvailability === "hidden"
    ? []
    : [
        { type: "divider" as const },
        {
          label:
            props.markReadAvailability === "disabled"
              ? i18n._("reader.markAllReadUnavailable")
              : i18n._("reader.markAllRead"),
          onClick: props.onRequestMarkRead,
          isDisabled:
            props.markReadAvailability === "disabled" || props.isMarkingRead,
          icon: <Icon icon="checkDouble" />,
        },
      ]
  const toolbar = (
    <Toolbar
      label={i18n._("reader.queue.actions")}
      size="lg"
      dividers={props.showMenu ? ["bottom"] : undefined}
      startContent={props.showMenu ? (
        <Button
          label={i18n._("reader.openSources")}
          icon={<Icon icon="menu" />}
          isIconOnly
          tooltip={i18n._("reader.openSources")}
          onClick={props.onOpenSources}
          variant="ghost"
        />
      ) : undefined}
      centerContent={(
        <div className="reader-queue-heading">
          <SourceHeading>{props.sourceLabel}</SourceHeading>
          <span>{i18n._("reader.queueVisibleCount", { count: props.entryCount })}</span>
        </div>
      )}
      endContent={
        <>
          <MoreMenu
            className="reader-queue-menu"
            ref={props.subscriptionMenuRef}
            label={i18n._("reader.queueMenu")}
            size="lg"
            items={[
              ...(props.subscriptionRefresh ? [{
                label: props.subscriptionRefresh.label,
                onClick: () => void props.subscriptionRefresh?.onRefresh(),
                isDisabled: props.subscriptionRefresh.isDisabled,
                icon: <RefreshIcon />,
              }] : []),
              ...(props.onEditSubscription ? [{
                label: i18n._("reader.editSubscription"),
                onClick: props.onEditSubscription,
                icon: <Icon icon="wrench" />,
              }] : []),
              ...(props.subscriptionRefresh || props.onEditSubscription
                ? [{ type: "divider" as const }]
                : []),
              {
                label: i18n._("reader.nextUnreadSource"),
                onClick: () => void props.onNextUnreadSource(),
                icon: <Icon icon="chevronRight" />,
              },
              {
                label: i18n._("reader.previousUnreadSource"),
                onClick: () => void props.onPreviousUnreadSource(),
                icon: <Icon icon="chevronLeft" />,
              },
              ...markReadItem,
              { type: "divider" as const },
              {
                label: i18n._("reader.queueShortcuts"),
                onClick: () => setShowShortcuts((visible) => !visible),
              },
            ]}
          />
          <Button
            label={i18n._("reader.reloadStored")}
            icon={<RefreshIcon />}
            isIconOnly
            tooltip={i18n._("reader.reloadStored")}
            onClick={() => void props.onReload()}
            variant="ghost"
          />
        </>
      }
    />
  )
  const content = (
    <>
      {toolbar}
      {showShortcuts ? (
        <div
          className="reader-queue-shortcuts"
          role="group"
          aria-label={i18n._("reader.queueShortcuts")}
        >
          <span className="reader-shortcut-label">
            {i18n._("reader.openEntryShortcut")}
          </span>
          <Kbd keys="j" /><Kbd keys="k" />
          <span className="reader-shortcut-label">
            {i18n._("reader.moveCursorShortcut")}
          </span>
          <Kbd keys="n" /><Kbd keys="p" />
          <span className="reader-shortcut-label">
            {i18n._("reader.unreadSourceShortcut")}
          </span>
          <Kbd keys="shift+j" /><Kbd keys="shift+k" />
        </div>
      ) : null}
    </>
  )
  return props.isCompact ? (
    <div className="reader-compact-navigation">{content}</div>
  ) : content
}
