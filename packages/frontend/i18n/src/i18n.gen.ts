// @ts-nocheck
/* oxlint-disable */
import { createElement, useMemo, type ComponentType, type JSX } from "react";
import { useTranslation, Trans, type TransProps } from "react-i18next";
type TypedTransProps<Value, Components, Context extends string | undefined = undefined> = Omit<TransProps<string, never, never, Context>, "values" | "ns" | "i18nKey"> & ({} extends Value ? {} : {
    values: Value;
}) & {
    components: Components;
};
function createProxy(initValue: (key: string) => any) {
    function define(key: string) {
        const value = initValue(key);
        Object.defineProperty(container, key, { value, configurable: true });
        return value;
    }
    const container = {
        __proto__: new Proxy({ __proto__: null }, {
            get(_, key) {
                if (typeof key === "symbol")
                    return undefined;
                return define(key);
            },
        }),
    };
    return new Proxy(container, {
        getPrototypeOf: () => null,
        setPrototypeOf: (_, v) => v === null,
        getOwnPropertyDescriptor: (_, key) => {
            if (typeof key === "symbol")
                return undefined;
            if (!(key in container))
                define(key);
            return Object.getOwnPropertyDescriptor(container, key);
        },
    });
}
export function useAFFiNEI18N(): {
    /**
      * `Back to my Content`
      */
    ["404.back"](): string;
    /**
      * `Sorry, you do not have access or this content does not exist...`
      */
    ["404.hint"](): string;
    /**
      * `Sign in to another account`
      */
    ["404.signOut"](): string;
    /**
      * `Atlas Wiki Cloud`
      */
    ["AFFiNE Cloud"](): string;
    /**
      * `All docs`
      */
    ["All pages"](): string;
    /**
      * `Bold`
      */
    Bold(): string;
    /**
      * `Cancel`
      */
    Cancel(): string;
    /**
      * `Click to replace photo`
      */
    ["Click to replace photo"](): string;
    /**
      * `Collections`
      */
    Collections(): string;
    /**
      * `Complete`
      */
    Complete(): string;
    /**
      * `Confirm`
      */
    Confirm(): string;
    /**
      * `Continue`
      */
    Continue(): string;
    /**
      * `Convert to `
      */
    ["Convert to "](): string;
    /**
      * `Copied link to clipboard`
      */
    ["Copied link to clipboard"](): string;
    /**
      * `Copied to clipboard`
      */
    ["Copied to clipboard"](): string;
    /**
      * `Copy`
      */
    Copy(): string;
    /**
      * `Create`
      */
    Create(): string;
    /**
      * `Created`
      */
    Created(): string;
    /**
      * `Colors`
      */
    Colors(): string;
    /**
      * `Invalid database file`
      */
    DB_FILE_INVALID(): string;
    /**
      * `Database file path invalid`
      */
    DB_FILE_PATH_INVALID(): string;
    /**
      * `Date`
      */
    Date(): string;
    /**
      * `Delete`
      */
    Delete(): string;
    /**
      * `Deleted`
      */
    Deleted(): string;
    /**
      * `Disable public sharing`
      */
    ["Disable Public Sharing"](): string;
    /**
      * `Divider`
      */
    Divider(): string;
    /**
      * `Edgeless`
      */
    Edgeless(): string;
    /**
      * `Edit`
      */
    Edit(): string;
    /**
      * `Enable`
      */
    Enable(): string;
    /**
      * `Full Backup`
      */
    ["Full Backup"](): string;
    /**
      * `Export a complete workspace backup. Todos have their own backup: Settings, Todos, Backup.`
      */
    ["Full Backup Description"](): string;
    /**
      * `Sync all cloud data and export a complete workspace backup. Todos have their own backup: Settings, Todos, Backup.`
      */
    ["Full Backup Hint"](): string;
    /**
      * `Quick Export`
      */
    ["Quick Export"](): string;
    /**
      * `Skip cloud synchronization and quickly export current data(some attachments or docs may be missing)`
      */
    ["Quick Export Description"](): string;
    /**
      * `Export failed`
      */
    ["Export failed"](): string;
    /**
      * `Export success`
      */
    ["Export success"](): string;
    /**
      * `Export to HTML`
      */
    ["Export to HTML"](): string;
    /**
      * `Export to Markdown`
      */
    ["Export to Markdown"](): string;
    /**
      * `Export to PNG`
      */
    ["Export to PNG"](): string;
    /**
      * `Favourite`
      */
    Favorite(): string;
    /**
      * `Favourited`
      */
    Favorited(): string;
    /**
      * `Favourites`
      */
    Favorites(): string;
    /**
      * `Feedback`
      */
    Feedback(): string;
    /**
      * `Found 0 results`
      */
    ["Find 0 result"](): string;
    /**
      * `Go back`
      */
    ["Go Back"](): string;
    /**
      * `Go forward`
      */
    ["Go Forward"](): string;
    /**
      * `Heading {{number}}`
      */
    Heading(options: {
        readonly number: string;
    }): string;
    /**
      * `Image`
      */
    Image(): string;
    /**
      * `Import`
      */
    Import(): string;
    /**
      * `Info`
      */
    Info(): string;
    /**
      * `Invite`
      */
    Invite(): string;
    /**
      * `Invite members`
      */
    ["Invite Members"](): string;
    /**
      * `Invited members will collaborate with you in current workspace`
      */
    ["Invite Members Message"](): string;
    /**
      * `Leave`
      */
    Leave(): string;
    /**
      * `Hyperlink (with selected text)`
      */
    Link(): string;
    /**
      * `Loading...`
      */
    Loading(): string;
    /**
      * `Local`
      */
    Local(): string;
    /**
      * `Member`
      */
    Member(): string;
    /**
      * `New doc`
      */
    ["New Page"](): string;
    /**
      * `Owner`
      */
    Owner(): string;
    /**
      * `Page`
      */
    Page(): string;
    /**
      * `Pen`
      */
    Pen(): string;
    /**
      * `Pending`
      */
    Pending(): string;
    /**
      * `Collaborator`
      */
    Collaborator(): string;
    /**
      * `Admin`
      */
    Admin(): string;
    /**
      * `Quick search`
      */
    ["Quick Search"](): string;
    /**
      * `Search`
      */
    ["Quick search"](): string;
    /**
      * `Recent`
      */
    Recent(): string;
    /**
      * `Remove photo`
      */
    ["Remove photo"](): string;
    /**
      * `Remove special filter`
      */
    ["Remove special filter"](): string;
    /**
      * `Rename`
      */
    Rename(): string;
    /**
      * `Retry`
      */
    Retry(): string;
    /**
      * `Save`
      */
    Save(): string;
    /**
      * `Select`
      */
    Select(): string;
    /**
      * `Sign in to Atlas Wiki`
      */
    ["Sign in"](): string;
    /**
      * `Sign in and enable`
      */
    ["Sign in and Enable"](): string;
    /**
      * `Sign out of Atlas Wiki`
      */
    ["Sign out"](): string;
    /**
      * `Snapshot`
      */
    Snapshot(): string;
    /**
      * `Storage`
      */
    Storage(): string;
    /**
      * `Successfully deleted`
      */
    ["Successfully deleted"](): string;
    /**
      * `Successfully joined!`
      */
    ["Successfully joined!"](): string;
    /**
      * `Switch`
      */
    Switch(): string;
    /**
      * `Sync`
      */
    Sync(): string;
    /**
      * `Tags`
      */
    Tags(): string;
    /**
      * `Text`
      */
    Text(): string;
    /**
      * `Title`
      */
    Title(): string;
    /**
      * `Trash`
      */
    Trash(): string;
    /**
      * `Unknown error`
      */
    UNKNOWN_ERROR(): string;
    /**
      * `Undo`
      */
    Undo(): string;
    /**
      * `Untitled`
      */
    Untitled(): string;
    /**
      * `Update workspace name success`
      */
    ["Update workspace name success"](): string;
    /**
      * `Updated`
      */
    Updated(): string;
    /**
      * `Upload`
      */
    Upload(): string;
    /**
      * `Users`
      */
    Users(): string;
    /**
      * `Visit workspace`
      */
    ["Visit Workspace"](): string;
    /**
      * `Workspace name`
      */
    ["Workspace Name"](): string;
    /**
      * `Workspace profile`
      */
    ["Workspace Profile"](): string;
    /**
      * `{{name}}'s settings`
      */
    ["Workspace Settings with name"](options: {
        readonly name: string;
    }): string;
    /**
      * `Zoom in`
      */
    ["Zoom in"](): string;
    /**
      * `Zoom out`
      */
    ["Zoom out"](): string;
    /**
      * `Unknown User`
      */
    ["Unknown User"](): string;
    /**
      * `Deleted User`
      */
    ["Deleted User"](): string;
    /**
      * `all`
      */
    all(): string;
    /**
      * `current`
      */
    current(): string;
    /**
      * `created at {{time}}`
      */
    ["created at"](options: {
        readonly time: string;
    }): string;
    /**
      * `last updated at {{time}}`
      */
    ["updated at"](options: {
        readonly time: string;
    }): string;
    /**
      * `Information about Atlas Wiki`
      */
    ["com.affine.aboutAFFiNE.subtitle"](): string;
    /**
      * `About Atlas Wiki`
      */
    ["com.affine.aboutAFFiNE.title"](): string;
    /**
      * `Version`
      */
    ["com.affine.aboutAFFiNE.version.title"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.ai.login-required.dialog-cancel"](): string;
    /**
      * `Sign in`
      */
    ["com.affine.ai.login-required.dialog-confirm"](): string;
    /**
      * `To use Atlas Wiki AI, please sign in to your Atlas Wiki Cloud account.`
      */
    ["com.affine.ai.login-required.dialog-content"](): string;
    /**
      * `Sign in to continue`
      */
    ["com.affine.ai.login-required.dialog-title"](): string;
    /**
      * `Customise the appearance of the client.`
      */
    ["com.affine.appearanceSettings.clientBorder.description"](): string;
    /**
      * `Client border style`
      */
    ["com.affine.appearanceSettings.clientBorder.title"](): string;
    /**
      * `Choose your colour mode`
      */
    ["com.affine.appearanceSettings.color.description"](): string;
    /**
      * `Colour mode`
      */
    ["com.affine.appearanceSettings.color.title"](): string;
    /**
      * `Edit all Atlas Wiki theme variables here`
      */
    ["com.affine.appearanceSettings.customize-theme.description"](): string;
    /**
      * `Customize Theme`
      */
    ["com.affine.appearanceSettings.customize-theme.title"](): string;
    /**
      * `Images`
      */
    ["com.affine.appearanceSettings.images.title"](): string;
    /**
      * `Smooth image rendering`
      */
    ["com.affine.appearanceSettings.images.antialiasing.title"](): string;
    /**
      * `When disabled, images are rendered using nearest-neighbor scaling for crisp pixels.`
      */
    ["com.affine.appearanceSettings.images.antialiasing.description"](): string;
    /**
      * `Reset all`
      */
    ["com.affine.appearanceSettings.customize-theme.reset"](): string;
    /**
      * `Open Theme Editor`
      */
    ["com.affine.appearanceSettings.customize-theme.open"](): string;
    /**
      * `Choose your font style`
      */
    ["com.affine.appearanceSettings.font.description"](): string;
    /**
      * `Font style`
      */
    ["com.affine.appearanceSettings.font.title"](): string;
    /**
      * `Mono`
      */
    ["com.affine.appearanceSettings.fontStyle.mono"](): string;
    /**
      * `Sans`
      */
    ["com.affine.appearanceSettings.fontStyle.sans"](): string;
    /**
      * `Serif`
      */
    ["com.affine.appearanceSettings.fontStyle.serif"](): string;
    /**
      * `Select the language for the interface.`
      */
    ["com.affine.appearanceSettings.language.description"](): string;
    /**
      * `Display language`
      */
    ["com.affine.appearanceSettings.language.title"](): string;
    /**
      * `Use background noise effect on the sidebar.`
      */
    ["com.affine.appearanceSettings.noisyBackground.description"](): string;
    /**
      * `Noise background on the sidebar`
      */
    ["com.affine.appearanceSettings.noisyBackground.title"](): string;
    /**
      * `Sidebar`
      */
    ["com.affine.appearanceSettings.sidebar.title"](): string;
    /**
      * `Customize your Atlas Wiki appearance`
      */
    ["com.affine.appearanceSettings.subtitle"](): string;
    /**
      * `Menubar`
      */
    ["com.affine.appearanceSettings.menubar.title"](): string;
    /**
      * `Enable menubar app`
      */
    ["com.affine.appearanceSettings.menubar.toggle"](): string;
    /**
      * `Display the menubar app in the tray for quick access to Atlas Wiki or meeting recordings.`
      */
    ["com.affine.appearanceSettings.menubar.description"](): string;
    /**
      * `Window behavior`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.title"](): string;
    /**
      * `Quick open from tray icon`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.openOnLeftClick.toggle"](): string;
    /**
      * `Open Atlas Wiki when left‑clicking the tray icon.`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.openOnLeftClick.description"](): string;
    /**
      * `Minimize to tray`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.minimizeToTray.toggle"](): string;
    /**
      * `Minimize Atlas Wiki to the system tray.`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.minimizeToTray.description"](): string;
    /**
      * `Close to tray`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.closeToTray.toggle"](): string;
    /**
      * `Close Atlas Wiki to the system tray.`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.closeToTray.description"](): string;
    /**
      * `Start minimized`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.startMinimized.toggle"](): string;
    /**
      * `Start Atlas Wiki minimized to the system tray.`
      */
    ["com.affine.appearanceSettings.menubar.windowBehavior.startMinimized.description"](): string;
    /**
      * `Open Journal`
      */
    ["com.affine.tray.open-journal"](): string;
    /**
      * `New Page`
      */
    ["com.affine.tray.new-page"](): string;
    /**
      * `New Edgeless`
      */
    ["com.affine.tray.new-edgeless"](): string;
    /**
      * `Meetings are disabled`
      */
    ["com.affine.tray.meetings-disabled"](): string;
    /**
      * `Required permissions not granted`
      */
    ["com.affine.tray.meetings-permissions-missing"](): string;
    /**
      * `Start Recording Meeting`
      */
    ["com.affine.tray.start-recording"](): string;
    /**
      * `System audio (all audio will be recorded)`
      */
    ["com.affine.tray.record-system-audio"](): string;
    /**
      * `Recording`
      */
    ["com.affine.tray.recording"](): string;
    /**
      * `Recording ({{appName}})`
      */
    ["com.affine.tray.recording-app"](options: {
        readonly appName: string;
    }): string;
    /**
      * `Stop`
      */
    ["com.affine.tray.stop-recording"](): string;
    /**
      * `Meetings Settings...`
      */
    ["com.affine.tray.meetings-settings"](): string;
    /**
      * `Open Atlas Wiki`
      */
    ["com.affine.tray.open-affine"](): string;
    /**
      * `Menubar settings...`
      */
    ["com.affine.tray.menubar-settings"](): string;
    /**
      * `About {{appName}}`
      */
    ["com.affine.tray.about"](options: {
        readonly appName: string;
    }): string;
    /**
      * `Quit Atlas Wiki Completely...`
      */
    ["com.affine.tray.quit"](): string;
    /**
      * `Theme`
      */
    ["com.affine.appearanceSettings.theme.title"](): string;
    /**
      * `Appearance settings`
      */
    ["com.affine.appearanceSettings.title"](): string;
    /**
      * `Use transparency effect on the sidebar.`
      */
    ["com.affine.appearanceSettings.translucentUI.description"](): string;
    /**
      * `Translucent UI on the sidebar`
      */
    ["com.affine.appearanceSettings.translucentUI.title"](): string;
    /**
      * `Show linked doc in sidebar`
      */
    ["com.affine.appearanceSettings.showLinkedDocInSidebar.title"](): string;
    /**
      * `Control whether to show the structure of linked docs in the sidebar.`
      */
    ["com.affine.appearanceSettings.showLinkedDocInSidebar.description"](): string;
    /**
      * `Your current email is {{email}}. We'll send a confirmation link there first so you can securely switch to a new email address.`
      */
    ["com.affine.auth.change.email.message"](options: {
        readonly email: string;
    }): string;
    /**
      * `Please enter your new email address below. We will send a verification link to this email address to complete the process.`
      */
    ["com.affine.auth.change.email.page.subtitle"](): string;
    /**
      * `Change email address`
      */
    ["com.affine.auth.change.email.page.title"](): string;
    /**
      * `Later`
      */
    ["com.affine.auth.later"](): string;
    /**
      * `Open Atlas Wiki`
      */
    ["com.affine.auth.open.affine"](): string;
    /**
      * `Download app`
      */
    ["com.affine.auth.open.affine.download-app"](): string;
    /**
      * `Try again`
      */
    ["com.affine.auth.open.affine.try-again"](): string;
    /**
      * `Open here instead`
      */
    ["com.affine.auth.open.affine.doc.open-here"](): string;
    /**
      * `Edit settings`
      */
    ["com.affine.auth.open.affine.doc.edit-settings"](): string;
    /**
      * `Requires Atlas Wiki desktop app version 0.18 or later.`
      */
    ["com.affine.auth.open.affine.doc.footer-text"](): string;
    /**
      * `Please set a password of {{min}}-{{max}} characters with both letters and numbers to continue signing up with `
      */
    ["com.affine.auth.page.sent.email.subtitle"](options: Readonly<{
        min: string;
        max: string;
    }>): string;
    /**
      * `Welcome to Atlas Wiki, you're almost there!`
      */
    ["com.affine.auth.page.sent.email.title"](): string;
    /**
      * `Password`
      */
    ["com.affine.auth.password"](): string;
    /**
      * `Invalid password`
      */
    ["com.affine.auth.password.error"](): string;
    /**
      * `Set password failed`
      */
    ["com.affine.auth.password.set-failed"](): string;
    /**
      * `Reset password`
      */
    ["com.affine.auth.reset.password"](): string;
    /**
      * `You will receive an email with a link to reset your password. Please check your inbox.`
      */
    ["com.affine.auth.reset.password.message"](): string;
    /**
      * `Password reset successful`
      */
    ["com.affine.auth.reset.password.page.success"](): string;
    /**
      * `Reset your Atlas Wiki password`
      */
    ["com.affine.auth.reset.password.page.title"](): string;
    /**
      * `Send reset link`
      */
    ["com.affine.auth.send.reset.password.link"](): string;
    /**
      * `Send set link`
      */
    ["com.affine.auth.send.set.password.link"](): string;
    /**
      * `Send verification link`
      */
    ["com.affine.auth.send.verify.email.hint"](): string;
    /**
      * `Verification code`
      */
    ["com.affine.auth.sign.auth.code"](): string;
    /**
      * `Invalid verification code`
      */
    ["com.affine.auth.sign.auth.code.invalid"](): string;
    /**
      * `Continue with code`
      */
    ["com.affine.auth.sign.auth.code.continue"](): string;
    /**
      * `Resend code`
      */
    ["com.affine.auth.sign.auth.code.resend"](): string;
    /**
      * `Resend in {{second}}s`
      */
    ["com.affine.auth.sign.auth.code.resend.hint"](options: {
        readonly second: string;
    }): string;
    /**
      * `Sent`
      */
    ["com.affine.auth.sent"](): string;
    /**
      * `The verification link failed to be sent, please try again later.`
      */
    ["com.affine.auth.sent.change.email.fail"](): string;
    /**
      * `Reset password link has been sent.`
      */
    ["com.affine.auth.sent.change.password.hint"](): string;
    /**
      * `Your password has been updated! You can sign in to Atlas Wiki with the new password.`
      */
    ["com.affine.auth.sent.reset.password.success.message"](): string;
    /**
      * `Set password link has been sent.`
      */
    ["com.affine.auth.sent.set.password.hint"](): string;
    /**
      * `Your password has been saved! You can sign in to Atlas Wiki with email and password.`
      */
    ["com.affine.auth.sent.set.password.success.message"](): string;
    /**
      * `Save Email`
      */
    ["com.affine.auth.set.email.save"](): string;
    /**
      * `Set password`
      */
    ["com.affine.auth.set.password"](): string;
    /**
      * `Please set a password of {{min}}-{{max}} characters with both letters and numbers to continue signing up with `
      */
    ["com.affine.auth.set.password.message"](options: Readonly<{
        min: string;
        max: string;
    }>): string;
    /**
      * `Maximum {{max}} characters`
      */
    ["com.affine.auth.set.password.message.maxlength"](options: {
        readonly max: string;
    }): string;
    /**
      * `Minimum {{min}} characters`
      */
    ["com.affine.auth.set.password.message.minlength"](options: {
        readonly min: string;
    }): string;
    /**
      * `Password set successful`
      */
    ["com.affine.auth.set.password.page.success"](): string;
    /**
      * `Set your Atlas Wiki password`
      */
    ["com.affine.auth.set.password.page.title"](): string;
    /**
      * `Set a password at least {{min}} letters long`
      */
    ["com.affine.auth.set.password.placeholder"](options: {
        readonly min: string;
    }): string;
    /**
      * `Confirm password`
      */
    ["com.affine.auth.set.password.placeholder.confirm"](): string;
    /**
      * `Save password`
      */
    ["com.affine.auth.set.password.save"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.auth.sign-out.confirm-modal.cancel"](): string;
    /**
      * `Sign Out`
      */
    ["com.affine.auth.sign-out.confirm-modal.confirm"](): string;
    /**
      * `After signing out, synced workspaces associated with this account will be removed from this device. Signing in again will add them back.`
      */
    ["com.affine.auth.sign-out.confirm-modal.description"](): string;
    /**
      * `Sign out?`
      */
    ["com.affine.auth.sign-out.confirm-modal.title"](): string;
    /**
      * `If you haven't received the email, please check your spam folder.`
      */
    ["com.affine.auth.sign.auth.code.message"](): string;
    /**
      * `Sign in with magic link`
      */
    ["com.affine.auth.sign.auth.code.send-email.sign-in"](): string;
    /**
      * `Continue with email`
      */
    ["com.affine.auth.sign.email.continue"](): string;
    /**
      * `Invalid email`
      */
    ["com.affine.auth.sign.email.error"](): string;
    /**
      * `Enter your email address`
      */
    ["com.affine.auth.sign.email.placeholder"](): string;
    /**
      * `Sign in to Atlas Wiki`
      */
    ["com.affine.auth.sign.in"](): string;
    /**
      * `Confirm your email`
      */
    ["com.affine.auth.sign.in.sent.email.subtitle"](): string;
    /**
      * `Self-hosted Atlas Wiki`
      */
    ["com.affine.auth.sign.add-selfhosted.title"](): string;
    /**
      * `Connect to your Atlas Wiki server`
      */
    ["com.affine.auth.sign.add-selfhosted"](): string;
    /**
      * `Atlas Wiki Server URL`
      */
    ["com.affine.auth.sign.add-selfhosted.baseurl"](): string;
    /**
      * `Connect`
      */
    ["com.affine.auth.sign.add-selfhosted.connect-button"](): string;
    /**
      * `Unable to connect to the server.`
      */
    ["com.affine.auth.sign.add-selfhosted.error"](): string;
    /**
      * `This app only connects to servers on your local network over http. Use an https:// address, or the server's local IP address or .local name.`
      */
    ["com.affine.auth.sign.add-selfhosted.public-http"](): string;
    /**
      * `The app will automatically open or redirect to the web version. If you encounter any issues, you can also click the button below to manually open the Atlas Wiki app.`
      */
    ["com.affine.auth.sign.up.success.subtitle"](): string;
    /**
      * `Your account has been created and you're now signed in!`
      */
    ["com.affine.auth.sign.up.success.title"](): string;
    /**
      * `You have successfully signed in. The app will automatically open or redirect to the web version. if you encounter any issues, you can also click the button below to  manually open the Atlas Wiki app.`
      */
    ["com.affine.auth.signed.success.subtitle"](): string;
    /**
      * `You're almost there!`
      */
    ["com.affine.auth.signed.success.title"](): string;
    /**
      * `You have signed in to Atlas Wiki.`
      */
    ["com.affine.auth.toast.message.signed-in"](): string;
    /**
      * `Unable to sign in`
      */
    ["com.affine.auth.toast.title.failed"](): string;
    /**
      * `Signed in`
      */
    ["com.affine.auth.toast.title.signed-in"](): string;
    /**
      * `Your current email is {{email}}. We'll send a verification link to this email so you can confirm it belongs to you.`
      */
    ["com.affine.auth.verify.email.message"](options: {
        readonly email: string;
    }): string;
    /**
      * `Back`
      */
    ["com.affine.backButton"](): string;
    /**
      * `Your workspace is saved in this browser. When disk space is low, the browser may remove it automatically. Enable Atlas Wiki Sync to keep it safer.`
      */
    ["com.affine.banner.local-warning"](): string;
    /**
      * `Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec`
      */
    ["com.affine.calendar-date-picker.month-names"](): string;
    /**
      * `Today`
      */
    ["com.affine.calendar-date-picker.today"](): string;
    /**
      * `Su,Mo,Tu,We,Th,Fr,Sa`
      */
    ["com.affine.calendar-date-picker.week-days"](): string;
    /**
      * `Collections`
      */
    ["com.affine.cmdk.affine.category.affine.collections"](): string;
    /**
      * `Create`
      */
    ["com.affine.cmdk.affine.category.affine.creation"](): string;
    /**
      * `Edgeless`
      */
    ["com.affine.cmdk.affine.category.affine.edgeless"](): string;
    /**
      * `General`
      */
    ["com.affine.cmdk.affine.category.affine.general"](): string;
    /**
      * `Help`
      */
    ["com.affine.cmdk.affine.category.affine.help"](): string;
    /**
      * `Layout controls`
      */
    ["com.affine.cmdk.affine.category.affine.layout"](): string;
    /**
      * `Navigation`
      */
    ["com.affine.cmdk.affine.category.affine.navigation"](): string;
    /**
      * `Docs`
      */
    ["com.affine.cmdk.affine.category.affine.pages"](): string;
    /**
      * `Recent`
      */
    ["com.affine.cmdk.affine.category.affine.recent"](): string;
    /**
      * `Settings`
      */
    ["com.affine.cmdk.affine.category.affine.settings"](): string;
    /**
      * `Tags`
      */
    ["com.affine.cmdk.affine.category.affine.tags"](): string;
    /**
      * `Edgeless commands`
      */
    ["com.affine.cmdk.affine.category.editor.edgeless"](): string;
    /**
      * `Insert object`
      */
    ["com.affine.cmdk.affine.category.editor.insert-object"](): string;
    /**
      * `Doc Commands`
      */
    ["com.affine.cmdk.affine.category.editor.page"](): string;
    /**
      * `Results`
      */
    ["com.affine.cmdk.affine.category.results"](): string;
    /**
      * `Change client border style to`
      */
    ["com.affine.cmdk.affine.client-border-style.to"](): string;
    /**
      * `Change colour mode to`
      */
    ["com.affine.cmdk.affine.color-mode.to"](): string;
    /**
      * `Contact us`
      */
    ["com.affine.cmdk.affine.contact-us"](): string;
    /**
      * `New "{{keyWord}}" edgeless`
      */
    ["com.affine.cmdk.affine.create-new-edgeless-as"](options: {
        readonly keyWord: string;
    }): string;
    /**
      * `New "{{keyWord}}" page`
      */
    ["com.affine.cmdk.affine.create-new-page-as"](options: {
        readonly keyWord: string;
    }): string;
    /**
      * `Change display language to`
      */
    ["com.affine.cmdk.affine.display-language.to"](): string;
    /**
      * `Add to favourites`
      */
    ["com.affine.cmdk.affine.editor.add-to-favourites"](): string;
    /**
      * `Start presentation`
      */
    ["com.affine.cmdk.affine.editor.edgeless.presentation-start"](): string;
    /**
      * `Remove from favourites`
      */
    ["com.affine.cmdk.affine.editor.remove-from-favourites"](): string;
    /**
      * `Restore from trash`
      */
    ["com.affine.cmdk.affine.editor.restore-from-trash"](): string;
    /**
      * `This doc has been moved to the trash, you can either restore or permanently delete it.`
      */
    ["com.affine.cmdk.affine.editor.trash-footer-hint"](): string;
    /**
      * `Change font style to`
      */
    ["com.affine.cmdk.affine.font-style.to"](): string;
    /**
      * `Change default width for new pages in to standard`
      */
    ["com.affine.cmdk.affine.default-page-width-layout.standard"](): string;
    /**
      * `Change default width for new pages in to full width`
      */
    ["com.affine.cmdk.affine.default-page-width-layout.full-width"](): string;
    /**
      * `Change current page width to standard`
      */
    ["com.affine.cmdk.affine.current-page-width-layout.standard"](): string;
    /**
      * `Change current page width to full width`
      */
    ["com.affine.cmdk.affine.current-page-width-layout.full-width"](): string;
    /**
      * `Import workspace`
      */
    ["com.affine.cmdk.affine.import-workspace"](): string;
    /**
      * `Insert this link to the current doc`
      */
    ["com.affine.cmdk.affine.insert-link"](): string;
    /**
      * `Collapse left sidebar`
      */
    ["com.affine.cmdk.affine.left-sidebar.collapse"](): string;
    /**
      * `Expand left sidebar`
      */
    ["com.affine.cmdk.affine.left-sidebar.expand"](): string;
    /**
      * `Go to all docs`
      */
    ["com.affine.cmdk.affine.navigation.goto-all-pages"](): string;
    /**
      * `Go to trash`
      */
    ["com.affine.cmdk.affine.navigation.goto-trash"](): string;
    /**
      * `Go to workspace`
      */
    ["com.affine.cmdk.affine.navigation.goto-workspace"](): string;
    /**
      * `Go to Settings`
      */
    ["com.affine.cmdk.affine.navigation.open-settings"](): string;
    /**
      * `New edgeless`
      */
    ["com.affine.cmdk.affine.new-edgeless-page"](): string;
    /**
      * `New page`
      */
    ["com.affine.cmdk.affine.new-page"](): string;
    /**
      * `New workspace`
      */
    ["com.affine.cmdk.affine.new-workspace"](): string;
    /**
      * `Change noise background on the sidebar to`
      */
    ["com.affine.cmdk.affine.noise-background-on-the-sidebar.to"](): string;
    /**
      * `OFF`
      */
    ["com.affine.cmdk.affine.switch-state.off"](): string;
    /**
      * `ON`
      */
    ["com.affine.cmdk.affine.switch-state.on"](): string;
    /**
      * `Change translucent UI on the sidebar to`
      */
    ["com.affine.cmdk.affine.translucent-ui-on-the-sidebar.to"](): string;
    /**
      * `Search docs or paste link...`
      */
    ["com.affine.cmdk.docs.placeholder"](): string;
    /**
      * `Insert links`
      */
    ["com.affine.cmdk.insert-links"](): string;
    /**
      * `Switch to $t(com.affine.edgelessMode)`
      */
    ["com.affine.cmdk.switch-to-edgeless"](): string;
    /**
      * `Switch to $t(com.affine.pageMode)`
      */
    ["com.affine.cmdk.switch-to-page"](): string;
    /**
      * `Delete`
      */
    ["com.affine.collection-bar.action.tooltip.delete"](): string;
    /**
      * `Edit`
      */
    ["com.affine.collection-bar.action.tooltip.edit"](): string;
    /**
      * `Do you want to add a document to the current collection? If it is filtered based on rules, this will add a set of included rules.`
      */
    ["com.affine.collection.add-doc.confirm.description"](): string;
    /**
      * `Add new doc to this collection`
      */
    ["com.affine.collection.add-doc.confirm.title"](): string;
    /**
      * `Doc already exists`
      */
    ["com.affine.collection.addPage.alreadyExists"](): string;
    /**
      * `All collections`
      */
    ["com.affine.collection.allCollections"](): string;
    /**
      * `Empty collection`
      */
    ["com.affine.collection.emptyCollection"](): string;
    /**
      * `Collection is a smart folder where you can manually add docs or automatically add docs through rules.`
      */
    ["com.affine.collection.emptyCollectionDescription"](): string;
    /**
      * `Edit collection`
      */
    ["com.affine.collection.menu.edit"](): string;
    /**
      * `Rename`
      */
    ["com.affine.collection.menu.rename"](): string;
    /**
      * `Removed successfully`
      */
    ["com.affine.collection.removePage.success"](): string;
    /**
      * `No collections`
      */
    ["com.affine.collections.empty.message"](): string;
    /**
      * `New collection`
      */
    ["com.affine.collections.empty.new-collection-button"](): string;
    /**
      * `Collections`
      */
    ["com.affine.collections.header"](): string;
    /**
      * `Couldn't copy image`
      */
    ["com.affine.copy.asImage.notAvailable.title"](): string;
    /**
      * `The 'Copy as image' feature is only available on our desktop app. Please download and install the client to access this feature.`
      */
    ["com.affine.copy.asImage.notAvailable.message"](): string;
    /**
      * `Download Client`
      */
    ["com.affine.copy.asImage.notAvailable.action"](): string;
    /**
      * `Image copied`
      */
    ["com.affine.copy.asImage.success"](): string;
    /**
      * `Image copy failed`
      */
    ["com.affine.copy.asImage.failed"](): string;
    /**
      * `Copy as Markdown`
      */
    ["com.affine.export.copy-markdown"](): string;
    /**
      * `Copied as Markdown`
      */
    ["com.affine.export.copied-as-markdown"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.confirmModal.button.cancel"](): string;
    /**
      * `Deleting {{count}} tags cannot be undone, please proceed with caution.`
      */
    ["com.affine.delete-tags.confirm.multi-tag-description"](options: {
        readonly count: string;
    }): string;
    /**
      * `Delete tag?`
      */
    ["com.affine.delete-tags.confirm.title"](): string;
    /**
      * `{{count}} tag deleted`
    
      * - com.affine.delete-tags.count_one: `{{count}} tag deleted`
    
      * - com.affine.delete-tags.count_other: `{{count}} tags deleted`
      */
    ["com.affine.delete-tags.count"](options: {
        readonly count: string | number | bigint;
    }): string;
    /**
      * `{{count}} tag deleted`
      */
    ["com.affine.delete-tags.count_one"](options: {
        readonly count: string | number | bigint;
    }): string;
    /**
      * `{{count}} tags deleted`
      */
    ["com.affine.delete-tags.count_other"](options: {
        readonly count: string | number | bigint;
    }): string;
    /**
      * `Delete workspace from this device and optionally delete all data.`
      */
    ["com.affine.deleteLeaveWorkspace.description"](): string;
    /**
      * `Leave workspace`
      */
    ["com.affine.deleteLeaveWorkspace.leave"](): string;
    /**
      * `After you leave, you will not be able to access content within this workspace.`
      */
    ["com.affine.deleteLeaveWorkspace.leaveDescription"](): string;
    /**
      * `Docs`
      */
    ["com.affine.docs.header"](): string;
    /**
      * `Draw with a blank whiteboard`
      */
    ["com.affine.draw_with_a_blank_whiteboard"](): string;
    /**
      * `Edgeless mode`
      */
    ["com.affine.edgelessMode"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.editCollection.button.cancel"](): string;
    /**
      * `Create`
      */
    ["com.affine.editCollection.button.create"](): string;
    /**
      * `Docs`
      */
    ["com.affine.editCollection.pages"](): string;
    /**
      * `Clear selected`
      */
    ["com.affine.editCollection.pages.clear"](): string;
    /**
      * `Rename collection`
      */
    ["com.affine.editCollection.renameCollection"](): string;
    /**
      * `Rules`
      */
    ["com.affine.editCollection.rules"](): string;
    /**
      * `No results`
      */
    ["com.affine.editCollection.rules.empty.noResults"](): string;
    /**
      * `No docs meet the filtering rules`
      */
    ["com.affine.editCollection.rules.empty.noResults.tips"](): string;
    /**
      * `No rules`
      */
    ["com.affine.editCollection.rules.empty.noRules"](): string;
    /**
      * `is`
      */
    ["com.affine.editCollection.rules.include.is"](): string;
    /**
      * `is-not`
      */
    ["com.affine.editCollection.rules.include.is-not"](): string;
    /**
      * `Doc`
      */
    ["com.affine.editCollection.rules.include.page"](): string;
    /**
      * `Selected docs`
      */
    ["com.affine.editCollection.rules.include.title"](): string;
    /**
      * `Preview`
      */
    ["com.affine.editCollection.rules.preview"](): string;
    /**
      * `Reset`
      */
    ["com.affine.editCollection.rules.reset"](): string;
    /**
      * `automatically`
      */
    ["com.affine.editCollection.rules.tips.highlight"](): string;
    /**
      * `Save`
      */
    ["com.affine.editCollection.save"](): string;
    /**
      * `Save as new collection`
      */
    ["com.affine.editCollection.saveCollection"](): string;
    /**
      * `Search doc...`
      */
    ["com.affine.editCollection.search.placeholder"](): string;
    /**
      * `Collection is a smart folder where you can manually add docs or automatically add docs through rules.`
      */
    ["com.affine.editCollectionName.createTips"](): string;
    /**
      * `Name`
      */
    ["com.affine.editCollectionName.name"](): string;
    /**
      * `Collection name`
      */
    ["com.affine.editCollectionName.name.placeholder"](): string;
    /**
      * `Default to Edgeless mode`
      */
    ["com.affine.editorDefaultMode.edgeless"](): string;
    /**
      * `Default to Page mode`
      */
    ["com.affine.editorDefaultMode.page"](): string;
    /**
      * `Add docs`
      */
    ["com.affine.empty.collection-detail.action.add-doc"](): string;
    /**
      * `Add rules`
      */
    ["com.affine.empty.collection-detail.action.add-rule"](): string;
    /**
      * `Collection is a smart folder where you can manually add docs or automatically add docs through rules.`
      */
    ["com.affine.empty.collection-detail.description"](): string;
    /**
      * `Empty collection`
      */
    ["com.affine.empty.collection-detail.title"](): string;
    /**
      * `Add collection`
      */
    ["com.affine.empty.collections.action.new-collection"](): string;
    /**
      * `Create your first collection here.`
      */
    ["com.affine.empty.collections.description"](): string;
    /**
      * `Collection management`
      */
    ["com.affine.empty.collections.title"](): string;
    /**
      * `New doc`
      */
    ["com.affine.empty.docs.action.new-doc"](): string;
    /**
      * `Create your first doc here.`
      */
    ["com.affine.empty.docs.all-description"](): string;
    /**
      * `Docs management`
      */
    ["com.affine.empty.docs.title"](): string;
    /**
      * `Deleted docs will appear here.`
      */
    ["com.affine.empty.docs.trash-description"](): string;
    /**
      * `Create a new tag for your documents.`
      */
    ["com.affine.empty.tags.description"](): string;
    /**
      * `Tag management`
      */
    ["com.affine.empty.tags.title"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.enableAffineCloudModal.button.cancel"](): string;
    /**
      * `Enable Atlas Wiki Sync for {{workspaceName}}`
      */
    ["com.affine.enableAffineCloudModal.custom-server.title"](options: {
        readonly workspaceName: string;
    }): string;
    /**
      * `Choose where this workspace will sync.`
      */
    ["com.affine.enableAffineCloudModal.custom-server.description"](): string;
    /**
      * `Enable Atlas Wiki Sync`
      */
    ["com.affine.enableAffineCloudModal.custom-server.enable"](): string;
    /**
      * `Hide error`
      */
    ["com.affine.error.hide-error"](): string;
    /**
      * `Doc content is missing`
      */
    ["com.affine.error.no-page-root.title"](): string;
    /**
      * `It takes longer to load the doc content.`
      */
    ["com.affine.error.loading-timeout-error"](): string;
    /**
      * `Reload Atlas Wiki`
      */
    ["com.affine.error.reload"](): string;
    /**
      * `Something is wrong...`
      */
    ["com.affine.error.unexpected-error.title"](): string;
    /**
      * `Please request a new link.`
      */
    ["com.affine.expired.page.new-subtitle"](): string;
    /**
      * `This link has expired...`
      */
    ["com.affine.expired.page.title"](): string;
    /**
      * `Please try it again later.`
      */
    ["com.affine.export.error.message"](): string;
    /**
      * `Export failed due to an unexpected error`
      */
    ["com.affine.export.error.title"](): string;
    /**
      * `Print`
      */
    ["com.affine.export.print"](): string;
    /**
      * `Please open the download folder to check.`
      */
    ["com.affine.export.success.message"](): string;
    /**
      * `Exported successfully`
      */
    ["com.affine.export.success.title"](): string;
    /**
      * `Add to favourites`
      */
    ["com.affine.favoritePageOperation.add"](): string;
    /**
      * `Remove from favourites`
      */
    ["com.affine.favoritePageOperation.remove"](): string;
    /**
      * `Filter`
      */
    ["com.affine.filter"](): string;
    /**
      * `Add Filter Rule`
      */
    ["com.affine.filter.add-filter"](): string;
    /**
      * `after`
      */
    ["com.affine.filter.after"](): string;
    /**
      * `before`
      */
    ["com.affine.filter.before"](): string;
    /**
      * `contains all`
      */
    ["com.affine.filter.contains all"](): string;
    /**
      * `contains one of`
      */
    ["com.affine.filter.contains one of"](): string;
    /**
      * `does not contains all`
      */
    ["com.affine.filter.does not contains all"](): string;
    /**
      * `does not contains one of`
      */
    ["com.affine.filter.does not contains one of"](): string;
    /**
      * `Empty`
      */
    ["com.affine.filter.empty"](): string;
    /**
      * `is`
      */
    ["com.affine.filter.is"](): string;
    /**
      * `is empty`
      */
    ["com.affine.filter.is empty"](): string;
    /**
      * `is not empty`
      */
    ["com.affine.filter.is not empty"](): string;
    /**
      * `Shared`
      */
    ["com.affine.filter.is-public"](): string;
    /**
      * `between`
      */
    ["com.affine.filter.between"](): string;
    /**
      * `last 3 days`
      */
    ["com.affine.filter.last 3 days"](): string;
    /**
      * `last 7 days`
      */
    ["com.affine.filter.last 7 days"](): string;
    /**
      * `last 15 days`
      */
    ["com.affine.filter.last 15 days"](): string;
    /**
      * `last 30 days`
      */
    ["com.affine.filter.last 30 days"](): string;
    /**
      * `this week`
      */
    ["com.affine.filter.this week"](): string;
    /**
      * `this month`
      */
    ["com.affine.filter.this month"](): string;
    /**
      * `this quarter`
      */
    ["com.affine.filter.this quarter"](): string;
    /**
      * `this year`
      */
    ["com.affine.filter.this year"](): string;
    /**
      * `Display`
      */
    ["com.affine.explorer.display-menu.button"](): string;
    /**
      * `Grouping`
      */
    ["com.affine.explorer.display-menu.grouping"](): string;
    /**
      * `Remove group`
      */
    ["com.affine.explorer.display-menu.grouping.remove"](): string;
    /**
      * `Ordering`
      */
    ["com.affine.explorer.display-menu.ordering"](): string;
    /**
      * `View in Page mode`
      */
    ["com.affine.header.mode-switch.page"](): string;
    /**
      * `View in Edgeless Canvas`
      */
    ["com.affine.header.mode-switch.edgeless"](): string;
    /**
      * `Read only`
      */
    ["com.affine.header.readonly-toggle.read-only"](): string;
    /**
      * `Editing`
      */
    ["com.affine.header.readonly-toggle.editing"](): string;
    /**
      * `Duplicate`
      */
    ["com.affine.header.option.duplicate"](): string;
    /**
      * `Open in desktop app`
      */
    ["com.affine.header.option.open-in-desktop"](): string;
    /**
      * `View all frames`
      */
    ["com.affine.header.option.view-frame"](): string;
    /**
      * `View table of contents`
      */
    ["com.affine.header.option.view-toc"](): string;
    /**
      * `Table of contents`
      */
    ["com.affine.header.menu.toc"](): string;
    /**
      * `Create into a New Workspace`
      */
    ["com.affine.import-template.dialog.createDocToNewWorkspace"](): string;
    /**
      * `Create doc to "{{workspace}}"`
      */
    ["com.affine.import-template.dialog.createDocToWorkspace"](options: {
        readonly workspace: string;
    }): string;
    /**
      * `Create doc with "{{templateName}}" template`
      */
    ["com.affine.import-template.dialog.createDocWithTemplate"](options: {
        readonly templateName: string;
    }): string;
    /**
      * `Failed to import template, please try again.`
      */
    ["com.affine.import-template.dialog.errorImport"](): string;
    /**
      * `Failed to load template, please try again.`
      */
    ["com.affine.import-template.dialog.errorLoad"](): string;
    /**
      * `Create into a New Workspace`
      */
    ["com.affine.import-clipper.dialog.createDocToNewWorkspace"](): string;
    /**
      * `Create doc to "{{workspace}}"`
      */
    ["com.affine.import-clipper.dialog.createDocToWorkspace"](options: {
        readonly workspace: string;
    }): string;
    /**
      * `Create doc from Web Clipper`
      */
    ["com.affine.import-clipper.dialog.createDocFromClipper"](): string;
    /**
      * `Failed to import content, please try again.`
      */
    ["com.affine.import-clipper.dialog.errorImport"](): string;
    /**
      * `Failed to load content, please try again.`
      */
    ["com.affine.import-clipper.dialog.errorLoad"](): string;
    /**
      * `Support Markdown/Notion`
      */
    ["com.affine.import_file"](): string;
    /**
      * `Bear (.bear2bk) (Experimental)`
      */
    ["com.affine.import.bear"](): string;
    /**
      * `Import your Bear note backup. Tags will be converted to Atlas Wiki tags and folders.`
      */
    ["com.affine.import.bear.tooltip"](): string;
    /**
      * `Docx`
      */
    ["com.affine.import.docx"](): string;
    /**
      * `Import your .docx file.`
      */
    ["com.affine.import.docx.tooltip"](): string;
    /**
      * `HTML`
      */
    ["com.affine.import.html-files"](): string;
    /**
      * `This is an experimental feature that is not perfect and may cause your data to be missing after import.`
      */
    ["com.affine.import.html-files.tooltip"](): string;
    /**
      * `Markdown files (.md)`
      */
    ["com.affine.import.markdown-files"](): string;
    /**
      * `Markdown with media files (.zip)`
      */
    ["com.affine.import.markdown-with-media-files"](): string;
    /**
      * `Please upload a markdown zip file with attachments, experimental function, there may be data loss.`
      */
    ["com.affine.import.markdown-with-media-files.tooltip"](): string;
    /**
      * `If you'd like to request support for additional file types, feel free to let us know on`
      */
    ["com.affine.import.modal.tip"](): string;
    /**
      * `Notion (Experimental)`
      */
    ["com.affine.import.notion"](): string;
    /**
      * `Import your Notion data. Supported import formats: HTML with subpages.`
      */
    ["com.affine.import.notion.tooltip"](): string;
    /**
      * `OneNote (Experimental)`
      */
    ["com.affine.import.onenote"](): string;
    /**
      * `Import a OneNote .one, .onetoc2, or .onepkg file. Available in the desktop app.`
      */
    ["com.affine.import.onenote.tooltip"](): string;
    /**
      * `This format importer is available in the Atlas Wiki desktop app.`
      */
    ["com.affine.import.onenote.desktop-only"](): string;
    /**
      * `Obsidian Vault (Experimental)`
      */
    ["com.affine.import.obsidian"](): string;
    /**
      * `Import an Obsidian vault. Select a folder to import all notes, images, and assets with wikilinks resolved.`
      */
    ["com.affine.import.obsidian.tooltip"](): string;
    /**
      * `Snapshot`
      */
    ["com.affine.import.snapshot"](): string;
    /**
      * `Import your Atlas Wiki workspace and page snapshot file.`
      */
    ["com.affine.import.snapshot.tooltip"](): string;
    /**
      * `.affine file`
      */
    ["com.affine.import.dotaffinefile"](): string;
    /**
      * `Import your Atlas Wiki db file (.affine)`
      */
    ["com.affine.import.dotaffinefile.tooltip"](): string;
    /**
      * `No file selected`
      */
    ["com.affine.import.status.failed.message.no-file-selected"](): string;
    /**
      * `Import failure`
      */
    ["com.affine.import.status.failed.title"](): string;
    /**
      * `Importing your workspace data, please wait patiently.`
      */
    ["com.affine.import.status.importing.message"](): string;
    /**
      * `Importing...`
      */
    ["com.affine.import.status.importing.title"](): string;
    /**
      * `Your document has been imported successfully, thank you for choosing Atlas Wiki. Any questions please feel free to feedback to us`
      */
    ["com.affine.import.status.success.message"](): string;
    /**
      * `Import completed`
      */
    ["com.affine.import.status.success.title"](): string;
    /**
      * `Some items were skipped or only partly imported:`
      */
    ["com.affine.import.status.warning.message"](): string;
    /**
      * `Import completed with warnings`
      */
    ["com.affine.import.status.warning.title"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.inviteModal.button.cancel"](): string;
    /**
      * `Maybe later`
      */
    ["com.affine.issue-feedback.cancel"](): string;
    /**
      * `Create issue on GitHub`
      */
    ["com.affine.issue-feedback.confirm"](): string;
    /**
      * `Got feedback? We're all ears! Create an issue on GitHub to let us know your thoughts and suggestions`
      */
    ["com.affine.issue-feedback.description"](): string;
    /**
      * `Share your feedback on GitHub`
      */
    ["com.affine.issue-feedback.title"](): string;
    /**
      * `Journals`
      */
    ["com.affine.journal.app-sidebar-title"](): string;
    /**
      * `{{count}} more articles`
      */
    ["com.affine.journal.conflict-show-more"](options: {
        readonly count: string;
    }): string;
    /**
      * `Created`
      */
    ["com.affine.journal.created-today"](): string;
    /**
      * `You haven't created anything yet`
      */
    ["com.affine.journal.daily-count-created-empty-tips"](): string;
    /**
      * `You haven't updated anything yet`
      */
    ["com.affine.journal.daily-count-updated-empty-tips"](): string;
    /**
      * `Updated`
      */
    ["com.affine.journal.updated-today"](): string;
    /**
      * `No journal for this day`
      */
    ["com.affine.journal.placeholder.title"](): string;
    /**
      * `Create one to start writing.`
      */
    ["com.affine.journal.placeholder.description"](): string;
    /**
      * `Create journal`
      */
    ["com.affine.journal.placeholder.create"](): string;
    /**
      * `Align center`
      */
    ["com.affine.keyboardShortcuts.alignCenter"](): string;
    /**
      * `Align left`
      */
    ["com.affine.keyboardShortcuts.alignLeft"](): string;
    /**
      * `Align right`
      */
    ["com.affine.keyboardShortcuts.alignRight"](): string;
    /**
      * `Append to daily note`
      */
    ["com.affine.keyboardShortcuts.appendDailyNote"](): string;
    /**
      * `Body text`
      */
    ["com.affine.keyboardShortcuts.bodyText"](): string;
    /**
      * `Bold`
      */
    ["com.affine.keyboardShortcuts.bold"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.keyboardShortcuts.cancel"](): string;
    /**
      * `Code block`
      */
    ["com.affine.keyboardShortcuts.codeBlock"](): string;
    /**
      * `Copy private link`
      */
    ["com.affine.keyboardShortcuts.copy-private-link"](): string;
    /**
      * `Connector`
      */
    ["com.affine.keyboardShortcuts.connector"](): string;
    /**
      * `Divider`
      */
    ["com.affine.keyboardShortcuts.divider"](): string;
    /**
      * `Expand/collapse sidebar`
      */
    ["com.affine.keyboardShortcuts.expandOrCollapseSidebar"](): string;
    /**
      * `Go back`
      */
    ["com.affine.keyboardShortcuts.goBack"](): string;
    /**
      * `Go forward`
      */
    ["com.affine.keyboardShortcuts.goForward"](): string;
    /**
      * `Group`
      */
    ["com.affine.keyboardShortcuts.group"](): string;
    /**
      * `Group as database`
      */
    ["com.affine.keyboardShortcuts.groupDatabase"](): string;
    /**
      * `Hand`
      */
    ["com.affine.keyboardShortcuts.hand"](): string;
    /**
      * `Heading {{number}}`
      */
    ["com.affine.keyboardShortcuts.heading"](options: {
        readonly number: string;
    }): string;
    /**
      * `Image`
      */
    ["com.affine.keyboardShortcuts.image"](): string;
    /**
      * `Increase indent`
      */
    ["com.affine.keyboardShortcuts.increaseIndent"](): string;
    /**
      * `Inline code`
      */
    ["com.affine.keyboardShortcuts.inlineCode"](): string;
    /**
      * `Italic`
      */
    ["com.affine.keyboardShortcuts.italic"](): string;
    /**
      * `Hyperlink (with selected text)`
      */
    ["com.affine.keyboardShortcuts.link"](): string;
    /**
      * `Move down`
      */
    ["com.affine.keyboardShortcuts.moveDown"](): string;
    /**
      * `Move up`
      */
    ["com.affine.keyboardShortcuts.moveUp"](): string;
    /**
      * `New doc`
      */
    ["com.affine.keyboardShortcuts.newPage"](): string;
    /**
      * `Note`
      */
    ["com.affine.keyboardShortcuts.note"](): string;
    /**
      * `Pen`
      */
    ["com.affine.keyboardShortcuts.pen"](): string;
    /**
      * `Quick search`
      */
    ["com.affine.keyboardShortcuts.quickSearch"](): string;
    /**
      * `Redo`
      */
    ["com.affine.keyboardShortcuts.redo"](): string;
    /**
      * `Reduce indent`
      */
    ["com.affine.keyboardShortcuts.reduceIndent"](): string;
    /**
      * `Select`
      */
    ["com.affine.keyboardShortcuts.select"](): string;
    /**
      * `Select all`
      */
    ["com.affine.keyboardShortcuts.selectAll"](): string;
    /**
      * `Shape`
      */
    ["com.affine.keyboardShortcuts.shape"](): string;
    /**
      * `Strikethrough`
      */
    ["com.affine.keyboardShortcuts.strikethrough"](): string;
    /**
      * `Check keyboard shortcuts quickly`
      */
    ["com.affine.keyboardShortcuts.subtitle"](): string;
    /**
      * `Switch view`
      */
    ["com.affine.keyboardShortcuts.switch"](): string;
    /**
      * `Text`
      */
    ["com.affine.keyboardShortcuts.text"](): string;
    /**
      * `Keyboard shortcuts`
      */
    ["com.affine.keyboardShortcuts.title"](): string;
    /**
      * `Ungroup`
      */
    ["com.affine.keyboardShortcuts.unGroup"](): string;
    /**
      * `Underline`
      */
    ["com.affine.keyboardShortcuts.underline"](): string;
    /**
      * `Undo`
      */
    ["com.affine.keyboardShortcuts.undo"](): string;
    /**
      * `Zoom in`
      */
    ["com.affine.keyboardShortcuts.zoomIn"](): string;
    /**
      * `Zoom out`
      */
    ["com.affine.keyboardShortcuts.zoomOut"](): string;
    /**
      * `Zoom to 100%`
      */
    ["com.affine.keyboardShortcuts.zoomTo100"](): string;
    /**
      * `Zoom to fit`
      */
    ["com.affine.keyboardShortcuts.zoomToFit"](): string;
    /**
      * `Zoom to selection`
      */
    ["com.affine.keyboardShortcuts.zoomToSelection"](): string;
    /**
      * `Last 30 days`
      */
    ["com.affine.last30Days"](): string;
    /**
      * `Last 7 days`
      */
    ["com.affine.last7Days"](): string;
    /**
      * `Loading`
      */
    ["com.affine.loading"](): string;
    /**
      * `Loading document content, please wait a moment.`
      */
    ["com.affine.loading.description"](): string;
    /**
      * `Rename`
      */
    ["com.affine.menu.rename"](): string;
    /**
      * `No results found`
      */
    ["com.affine.mobile.search.empty"](): string;
    /**
      * `App version`
      */
    ["com.affine.mobile.setting.about.appVersion"](): string;
    /**
      * `About`
      */
    ["com.affine.mobile.setting.about.title"](): string;
    /**
      * `Font style`
      */
    ["com.affine.mobile.setting.appearance.font"](): string;
    /**
      * `Display language`
      */
    ["com.affine.mobile.setting.appearance.language"](): string;
    /**
      * `Color mode`
      */
    ["com.affine.mobile.setting.appearance.theme"](): string;
    /**
      * `Appearance`
      */
    ["com.affine.mobile.setting.appearance.title"](): string;
    /**
      * `Experimental features`
      */
    ["com.affine.mobile.setting.experimental.features"](): string;
    /**
      * `Experimental`
      */
    ["com.affine.mobile.setting.experimental.title"](): string;
    /**
      * `Settings`
      */
    ["com.affine.mobile.setting.header-title"](): string;
    /**
      * `Star us on GitHub`
      */
    ["com.affine.mobile.setting.others.github"](): string;
    /**
      * `Discord group`
      */
    ["com.affine.mobile.setting.others.discord"](): string;
    /**
      * `Privacy`
      */
    ["com.affine.mobile.setting.others.privacy"](): string;
    /**
      * `Terms of use`
      */
    ["com.affine.mobile.setting.others.terms"](): string;
    /**
      * `Privacy & others`
      */
    ["com.affine.mobile.setting.others.title"](): string;
    /**
      * `Official website`
      */
    ["com.affine.mobile.setting.others.website"](): string;
    /**
      * `Delete Account`
      */
    ["com.affine.mobile.setting.others.delete-account"](): string;
    /**
      * `Danger Zone`
      */
    ["com.affine.mobile.setting.danger-zone.title"](): string;
    /**
      * `Invite a friend`
      */
    ["com.affine.mobile.setting.support.invite"](): string;
    /**
      * `Check out Atlas Wiki for notes, whiteboards, docs, and AI.`
      */
    ["com.affine.mobile.setting.support.invite-message"](): string;
    /**
      * `Rate Atlas Wiki`
      */
    ["com.affine.mobile.setting.support.rate"](): string;
    /**
      * `Support us`
      */
    ["com.affine.mobile.setting.support.title"](): string;
    /**
      * `Want to keep data local?`
      */
    ["com.affine.mobile.sign-in.skip.hint"](): string;
    /**
      * `Start Atlas Wiki without an account`
      */
    ["com.affine.mobile.sign-in.skip.link"](): string;
    /**
      * `Older than a month`
      */
    ["com.affine.moreThan30Days"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.moveToTrash.confirmModal.cancel"](): string;
    /**
      * `Delete`
      */
    ["com.affine.moveToTrash.confirmModal.confirm"](): string;
    /**
      * `{{title}} will be moved to trash`
      */
    ["com.affine.moveToTrash.confirmModal.description"](options: {
        readonly title: string;
    }): string;
    /**
      * `{{ number }} docs will be moved to Trash`
      */
    ["com.affine.moveToTrash.confirmModal.description.multiple"](options: {
        readonly number: string;
    }): string;
    /**
      * `Delete doc?`
      */
    ["com.affine.moveToTrash.confirmModal.title"](): string;
    /**
      * `Delete {{ number }} docs?`
      */
    ["com.affine.moveToTrash.confirmModal.title.multiple"](options: {
        readonly number: string;
    }): string;
    /**
      * `Move to trash`
      */
    ["com.affine.moveToTrash.title"](): string;
    /**
      * `New tab`
      */
    ["com.affine.multi-tab.new-tab"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.nameWorkspace.button.cancel"](): string;
    /**
      * `Create`
      */
    ["com.affine.nameWorkspace.button.create"](): string;
    /**
      * `A workspace is your virtual space to capture, create and plan as just one person or together as a team.`
      */
    ["com.affine.nameWorkspace.description"](): string;
    /**
      * `Set a workspace name`
      */
    ["com.affine.nameWorkspace.placeholder"](): string;
    /**
      * `Workspace name`
      */
    ["com.affine.nameWorkspace.subtitle.workspace-name"](): string;
    /**
      * `Name your workspace`
      */
    ["com.affine.nameWorkspace.title"](): string;
    /**
      * `New page`
      */
    ["com.affine.new.page-mode"](): string;
    /**
      * `New edgeless`
      */
    ["com.affine.new_edgeless"](): string;
    /**
      * `Import`
      */
    ["com.affine.new_import"](): string;
    /**
      * `Page not found`
      */
    ["com.affine.notFoundPage.title"](): string;
    /**
      * `Add linked doc`
      */
    ["com.affine.page-operation.add-linked-page"](): string;
    /**
      * `{{ count }} more properties`
      */
    ["com.affine.page-properties.more-property.more"](options: {
        readonly count: string;
    }): string;
    /**
      * `{{ count }} more property`
      */
    ["com.affine.page-properties.more-property.one"](options: {
        readonly count: string;
    }): string;
    /**
      * `hide {{ count }} property`
      */
    ["com.affine.page-properties.hide-property.one"](options: {
        readonly count: string;
    }): string;
    /**
      * `hide {{ count }} properties`
      */
    ["com.affine.page-properties.hide-property.more"](options: {
        readonly count: string;
    }): string;
    /**
      * `Add property`
      */
    ["com.affine.page-properties.add-property"](): string;
    /**
      * `Config properties`
      */
    ["com.affine.page-properties.config-properties"](): string;
    /**
      * `Backlinks`
      */
    ["com.affine.page-properties.backlinks"](): string;
    /**
      * `Type`
      */
    ["com.affine.page-properties.create-property.menu.header"](): string;
    /**
      * `Added`
      */
    ["com.affine.page-properties.create-property.added"](): string;
    /**
      * `Icons`
      */
    ["com.affine.page-properties.icons"](): string;
    /**
      * `Local user`
      */
    ["com.affine.page-properties.local-user"](): string;
    /**
      * `Outgoing links`
      */
    ["com.affine.page-properties.outgoing-links"](): string;
    /**
      * `Info`
      */
    ["com.affine.page-properties.page-info"](): string;
    /**
      * `View Info`
      */
    ["com.affine.page-properties.page-info.view"](): string;
    /**
      * `No Record`
      */
    ["com.affine.page-properties.property-user-avatar-no-record"](): string;
    /**
      * `Empty`
      */
    ["com.affine.page-properties.property-value-placeholder"](): string;
    /**
      * `Always hide`
      */
    ["com.affine.page-properties.property.always-hide"](): string;
    /**
      * `Always show`
      */
    ["com.affine.page-properties.property.always-show"](): string;
    /**
      * `Checkbox`
      */
    ["com.affine.page-properties.property.checkbox"](): string;
    /**
      * `Created by`
      */
    ["com.affine.page-properties.property.createdBy"](): string;
    /**
      * `Date`
      */
    ["com.affine.page-properties.property.date"](): string;
    /**
      * `Hide in view`
      */
    ["com.affine.page-properties.property.hide-in-view"](): string;
    /**
      * `Hide in view when empty`
      */
    ["com.affine.page-properties.property.hide-in-view-when-empty"](): string;
    /**
      * `Hide when empty`
      */
    ["com.affine.page-properties.property.hide-when-empty"](): string;
    /**
      * `Number`
      */
    ["com.affine.page-properties.property.number"](): string;
    /**
      * `Progress`
      */
    ["com.affine.page-properties.property.progress"](): string;
    /**
      * `Remove property`
      */
    ["com.affine.page-properties.property.remove-property"](): string;
    /**
      * `Required`
      */
    ["com.affine.page-properties.property.required"](): string;
    /**
      * `Show in view`
      */
    ["com.affine.page-properties.property.show-in-view"](): string;
    /**
      * `Tags`
      */
    ["com.affine.page-properties.property.tags"](): string;
    /**
      * `Doc mode`
      */
    ["com.affine.page-properties.property.docPrimaryMode"](): string;
    /**
      * `Text`
      */
    ["com.affine.page-properties.property.text"](): string;
    /**
      * `Journal`
      */
    ["com.affine.page-properties.property.journal"](): string;
    /**
      * `Duplicated`
      */
    ["com.affine.page-properties.property.journal-duplicated"](): string;
    /**
      * `Remove journal mark`
      */
    ["com.affine.page-properties.property.journal-remove"](): string;
    /**
      * `Last edited by`
      */
    ["com.affine.page-properties.property.updatedBy"](): string;
    /**
      * `Created`
      */
    ["com.affine.page-properties.property.createdAt"](): string;
    /**
      * `Updated`
      */
    ["com.affine.page-properties.property.updatedAt"](): string;
    /**
      * `Edgeless theme`
      */
    ["com.affine.page-properties.property.edgelessTheme"](): string;
    /**
      * `Page width`
      */
    ["com.affine.page-properties.property.pageWidth"](): string;
    /**
      * `Template`
      */
    ["com.affine.page-properties.property.template"](): string;
    /**
      * `Add relevant identifiers or categories to the doc. Useful for organizing content, improving searchability, and grouping related docs together.`
      */
    ["com.affine.page-properties.property.tags.tooltips"](): string;
    /**
      * `Indicates that this doc is a journal entry or daily note. Facilitates easy capture of ideas, quick logging of thoughts, and ongoing personal reflection.`
      */
    ["com.affine.page-properties.property.journal.tooltips"](): string;
    /**
      * `Use a checkbox to indicate whether a condition is true or false. Useful for confirming options, toggling features, or tracking task states.`
      */
    ["com.affine.page-properties.property.checkbox.tooltips"](): string;
    /**
      * `Use a date field to select or display a specific date. Useful for scheduling, setting deadlines, or recording important events.`
      */
    ["com.affine.page-properties.property.date.tooltips"](): string;
    /**
      * `Enter a numeric value. Useful for quantities, measurements, or ranking items.`
      */
    ["com.affine.page-properties.property.number.tooltips"](): string;
    /**
      * `Enter text. Useful for descriptions, comments, notes, or any other free-form text input.`
      */
    ["com.affine.page-properties.property.text.tooltips"](): string;
    /**
      * `Displays the author of the current doc. Useful for tracking doc ownership, accountability, and collaboration.`
      */
    ["com.affine.page-properties.property.createdBy.tooltips"](): string;
    /**
      * `Displays the last editor of the current doc. Useful for tracking recent changes.`
      */
    ["com.affine.page-properties.property.updatedBy.tooltips"](): string;
    /**
      * `Record the last modification timestamp. Useful for tracking changes, identifying recent updates, or monitoring content freshness.`
      */
    ["com.affine.page-properties.property.updatedAt.tooltips"](): string;
    /**
      * `Track when a doc was first created. Useful for maintaining record history, sorting by creation date, or auditing content chronologically.`
      */
    ["com.affine.page-properties.property.createdAt.tooltips"](): string;
    /**
      * `Select the doc mode from Page Mode, Edgeless Mode, or Auto. Useful for choosing the best display for your content.`
      */
    ["com.affine.page-properties.property.docPrimaryMode.tooltips"](): string;
    /**
      * `Select the doc theme from Light, Dark, or System. Useful for precise control over content viewing style.`
      */
    ["com.affine.page-properties.property.edgelessTheme.tooltips"](): string;
    /**
      * `Control the width of this page to fit content display needs.`
      */
    ["com.affine.page-properties.property.pageWidth.tooltips"](): string;
    /**
      * `Mark this doc as a template, which can be used to create new docs.`
      */
    ["com.affine.page-properties.property.template.tooltips"](): string;
    /**
      * `Created by {{userName}}`
      */
    ["com.affine.page-properties.property.createdBy.tip"](options: {
        readonly userName: string;
    }): string;
    /**
      * `Last edited by {{userName}}`
      */
    ["com.affine.page-properties.property.updatedBy.tip"](options: {
        readonly userName: string;
    }): string;
    /**
      * `Properties`
      */
    ["com.affine.propertySidebar.property-list.section"](): string;
    /**
      * `Add more properties`
      */
    ["com.affine.propertySidebar.add-more.section"](): string;
    /**
      * `Open tag page`
      */
    ["com.affine.page-properties.tags.open-tags-page"](): string;
    /**
      * `Select tag or create one`
      */
    ["com.affine.page-properties.tags.selector-header-title"](): string;
    /**
      * `Display`
      */
    ["com.affine.page.display"](): string;
    /**
      * `Display properties`
      */
    ["com.affine.page.display.display-properties"](): string;
    /**
      * `Body notes`
      */
    ["com.affine.page.display.display-properties.body-notes"](): string;
    /**
      * `Grouping`
      */
    ["com.affine.page.display.grouping"](): string;
    /**
      * `Favourites`
      */
    ["com.affine.page.display.grouping.group-by-favourites"](): string;
    /**
      * `Tag`
      */
    ["com.affine.page.display.grouping.group-by-tag"](): string;
    /**
      * `Untagged`
      */
    ["com.affine.page.display.grouping.group-by-tag.untagged"](): string;
    /**
      * `No grouping`
      */
    ["com.affine.page.display.grouping.no-grouping"](): string;
    /**
      * `List option`
      */
    ["com.affine.page.display.list-option"](): string;
    /**
      * `Clear selection`
      */
    ["com.affine.page.group-header.clear"](): string;
    /**
      * `Favourited`
      */
    ["com.affine.page.group-header.favourited"](): string;
    /**
      * `Not favourited`
      */
    ["com.affine.page.group-header.not-favourited"](): string;
    /**
      * `Select all`
      */
    ["com.affine.page.group-header.select-all"](): string;
    /**
      * `Created by {{name}}`
      */
    ["com.affine.page.toolbar.created_by"](options: {
        readonly name: string;
    }): string;
    /**
      * `Doc mode`
      */
    ["com.affine.pageMode"](): string;
    /**
      * `Edgeless`
      */
    ["com.affine.pageMode.edgeless"](): string;
    /**
      * `Page`
      */
    ["com.affine.pageMode.page"](): string;
    /**
      * `Workspaces created by {{planName}} users are limited to {{quota}} members. To add more collaborators, you can:`
      */
    ["com.affine.payment.member-limit.description"](options: Readonly<{
        planName: string;
        quota: string;
    }>): string;
    /**
      * `Upgrade to Atlas Wiki Pro for expanded member capacity`
      */
    ["com.affine.payment.member-limit.description.tips-for-free-plan"](): string;
    /**
      * `Convert to a Team Workspace for unlimited collaboration`
      */
    ["com.affine.payment.member-limit.description.tips-1"](): string;
    /**
      * `Or create a new workspace`
      */
    ["com.affine.payment.member-limit.description.tips-2"](): string;
    /**
      * `You have reached the limit`
      */
    ["com.affine.payment.member-limit.title"](): string;
    /**
      * `Invite team members`
      */
    ["com.affine.payment.member.team.invite.title"](): string;
    /**
      * `Invite new members to join your workspace via email or share an invite link`
      */
    ["com.affine.payment.member.team.invite.description"](): string;
    /**
      * `Email Invite`
      */
    ["com.affine.payment.member.team.invite.email-invite"](): string;
    /**
      * `Invite Link`
      */
    ["com.affine.payment.member.team.invite.invite-link"](): string;
    /**
      * `Enter email addresses (separated by commas)`
      */
    ["com.affine.payment.member.team.invite.email-placeholder"](): string;
    /**
      * `Send Invites`
      */
    ["com.affine.payment.member.team.invite.send-invites"](): string;
    /**
      * `Link expiration`
      */
    ["com.affine.payment.member.team.invite.link-expiration"](): string;
    /**
      * `{{number}} days`
      */
    ["com.affine.payment.member.team.invite.expiration-date"](options: {
        readonly number: string;
    }): string;
    /**
      * `To expire at: {{expireTime}}`
      */
    ["com.affine.payment.member.team.invite.expire-at"](options: {
        readonly expireTime: string;
    }): string;
    /**
      * `Invitation link`
      */
    ["com.affine.payment.member.team.invite.invitation-link"](): string;
    /**
      * `Generate a link to invite members to your workspace`
      */
    ["com.affine.payment.member.team.invite.invitation-link.description"](): string;
    /**
      * `Generate`
      */
    ["com.affine.payment.member.team.invite.generate"](): string;
    /**
      * `Copy`
      */
    ["com.affine.payment.member.team.invite.copy"](): string;
    /**
      * `Done`
      */
    ["com.affine.payment.member.team.invite.done"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.payment.modal.change.cancel"](): string;
    /**
      * `Change`
      */
    ["com.affine.payment.modal.change.confirm"](): string;
    /**
      * `Change your subscription`
      */
    ["com.affine.payment.modal.change.title"](): string;
    /**
      * `Cancel subscription`
      */
    ["com.affine.payment.modal.downgrade.cancel"](): string;
    /**
      * `You can still use Atlas Wiki Cloud Pro until the end of this billing period :)`
      */
    ["com.affine.payment.modal.downgrade.caption"](): string;
    /**
      * `Keep Atlas Wiki Cloud Pro`
      */
    ["com.affine.payment.modal.downgrade.confirm"](): string;
    /**
      * `Keep Team plan`
      */
    ["com.affine.payment.modal.downgrade.team-confirm"](): string;
    /**
      * `We're sorry to see you go, but we're always working to improve, and your feedback is welcome. We hope to see you return in the future.`
      */
    ["com.affine.payment.modal.downgrade.content"](): string;
    /**
      * `Are you sure?`
      */
    ["com.affine.payment.modal.downgrade.title"](): string;
    /**
      * `End checkout`
      */
    ["com.affine.payment.modal.end-checkout.confirm"](): string;
    /**
      * `End your open Stripe checkout before starting a new one for this plan.`
      */
    ["com.affine.payment.modal.end-checkout.description"](): string;
    /**
      * `End the previous checkout?`
      */
    ["com.affine.payment.modal.end-checkout.title"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.payment.modal.resume.cancel"](): string;
    /**
      * `Confirm`
      */
    ["com.affine.payment.modal.resume.confirm"](): string;
    /**
      * `Are you sure you want to resume the subscription for your pro account? This means your payment method will be charged automatically at the end of each billing cycle, starting from the next billing cycle.`
      */
    ["com.affine.payment.modal.resume.content"](): string;
    /**
      * `Resume auto-renewal?`
      */
    ["com.affine.payment.modal.resume.title"](): string;
    /**
      * `Upgrade`
      */
    ["com.affine.payment.upgrade"](): string;
    /**
      * `Close`
      */
    ["com.affine.peek-view-controls.close"](): string;
    /**
      * `Open this doc`
      */
    ["com.affine.peek-view-controls.open-doc"](): string;
    /**
      * `Open in edgeless`
      */
    ["com.affine.peek-view-controls.open-doc-in-edgeless"](): string;
    /**
      * `Open in new tab`
      */
    ["com.affine.peek-view-controls.open-doc-in-new-tab"](): string;
    /**
      * `Open in split view`
      */
    ["com.affine.peek-view-controls.open-doc-in-split-view"](): string;
    /**
      * `Open doc info`
      */
    ["com.affine.peek-view-controls.open-info"](): string;
    /**
      * `Open this attachment`
      */
    ["com.affine.peek-view-controls.open-attachment"](): string;
    /**
      * `Open in new tab`
      */
    ["com.affine.peek-view-controls.open-attachment-in-new-tab"](): string;
    /**
      * `Open in split view`
      */
    ["com.affine.peek-view-controls.open-attachment-in-split-view"](): string;
    /**
      * `Open in center peek`
      */
    ["com.affine.peek-view-controls.open-doc-in-center-peek"](): string;
    /**
      * `Copy link`
      */
    ["com.affine.peek-view-controls.copy-link"](): string;
    /**
      * `Click or drag`
      */
    ["com.affine.split-view-drag-handle.tooltip"](): string;
    /**
      * `Split view does not support folders.`
      */
    ["com.affine.split-view-folder-warning.description"](): string;
    /**
      * `Do not show this again`
      */
    ["do-not-show-this-again"](): string;
    /**
      * `New`
      */
    ["com.affine.quicksearch.group.creation"](): string;
    /**
      * `Search locally`
      */
    ["com.affine.quicksearch.search-locally"](): string;
    /**
      * `Search for "{{query}}"`
      */
    ["com.affine.quicksearch.group.searchfor"](options: {
        readonly query: string;
    }): string;
    /**
      * `Search for "{{query}}" (locally)`
      */
    ["com.affine.quicksearch.group.searchfor-locally"](options: {
        readonly query: string;
    }): string;
    /**
      * `Reset sync`
      */
    ["com.affine.resetSyncStatus.button"](): string;
    /**
      * `This operation may fix some synchronization issues.`
      */
    ["com.affine.resetSyncStatus.description"](): string;
    /**
      * `Collections`
      */
    ["com.affine.rootAppSidebar.collections"](): string;
    /**
      * `Notifications`
      */
    ["com.affine.rootAppSidebar.notifications"](): string;
    /**
      * `Only doc can be placed on here`
      */
    ["com.affine.rootAppSidebar.doc.link-doc-only"](): string;
    /**
      * `No linked docs`
      */
    ["com.affine.rootAppSidebar.docs.no-subdoc"](): string;
    /**
      * `Loading linked docs...`
      */
    ["com.affine.rootAppSidebar.docs.references-loading"](): string;
    /**
      * `New doc`
      */
    ["com.affine.rootAppSidebar.explorer.collection-add-tooltip"](): string;
    /**
      * `New collection`
      */
    ["com.affine.rootAppSidebar.explorer.collection-section-add-tooltip"](): string;
    /**
      * `New linked doc`
      */
    ["com.affine.rootAppSidebar.explorer.doc-add-tooltip"](): string;
    /**
      * `Copy`
      */
    ["com.affine.rootAppSidebar.explorer.drop-effect.copy"](): string;
    /**
      * `Link`
      */
    ["com.affine.rootAppSidebar.explorer.drop-effect.link"](): string;
    /**
      * `Move`
      */
    ["com.affine.rootAppSidebar.explorer.drop-effect.move"](): string;
    /**
      * `New doc`
      */
    ["com.affine.rootAppSidebar.explorer.fav-section-add-tooltip"](): string;
    /**
      * `New doc`
      */
    ["com.affine.rootAppSidebar.explorer.organize-add-tooltip"](): string;
    /**
      * `New folder`
      */
    ["com.affine.rootAppSidebar.explorer.organize-section-add-tooltip"](): string;
    /**
      * `New doc`
      */
    ["com.affine.rootAppSidebar.explorer.tag-add-tooltip"](): string;
    /**
      * `New tag`
      */
    ["com.affine.rootAppSidebar.explorer.tag-section-add-tooltip"](): string;
    /**
      * `Favourites`
      */
    ["com.affine.rootAppSidebar.favorites"](): string;
    /**
      * `No favourites`
      */
    ["com.affine.rootAppSidebar.favorites.empty"](): string;
    /**
      * `Migration data`
      */
    ["com.affine.rootAppSidebar.migration-data"](): string;
    /**
      * `Empty the old favourites`
      */
    ["com.affine.rootAppSidebar.migration-data.clean-all"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.rootAppSidebar.migration-data.clean-all.cancel"](): string;
    /**
      * `OK`
      */
    ["com.affine.rootAppSidebar.migration-data.clean-all.confirm"](): string;
    /**
      * `The old "Favourites" will be replaced`
      */
    ["com.affine.rootAppSidebar.migration-data.help"](): string;
    /**
      * `Empty the old favourites`
      */
    ["com.affine.rootAppSidebar.migration-data.help.clean-all"](): string;
    /**
      * `OK`
      */
    ["com.affine.rootAppSidebar.migration-data.help.confirm"](): string;
    /**
      * `Organize`
      */
    ["com.affine.rootAppSidebar.organize"](): string;
    /**
      * `Delete`
      */
    ["com.affine.rootAppSidebar.organize.delete"](): string;
    /**
      * `Remove from folder`
      */
    ["com.affine.rootAppSidebar.organize.delete-from-folder"](): string;
    /**
      * `Delete the folder will not delete any docs, tags, or collections.`
      */
    ["com.affine.rootAppSidebar.organize.delete.notify-message"](): string;
    /**
      * `Delete {{name}}`
      */
    ["com.affine.rootAppSidebar.organize.delete.notify-title"](options: {
        readonly name: string;
    }): string;
    /**
      * `No folders`
      */
    ["com.affine.rootAppSidebar.organize.empty"](): string;
    /**
      * `Empty folder`
      */
    ["com.affine.rootAppSidebar.organize.empty-folder"](): string;
    /**
      * `New folder`
      */
    ["com.affine.rootAppSidebar.organize.empty.new-folders-button"](): string;
    /**
      * `Add to favourites`
      */
    ["com.affine.rootAppSidebar.organize.folder-add-favorite"](): string;
    /**
      * `Remove from favourites`
      */
    ["com.affine.rootAppSidebar.organize.folder-rm-favorite"](): string;
    /**
      * `Add Collections`
      */
    ["com.affine.rootAppSidebar.organize.folder.add-collections"](): string;
    /**
      * `New doc`
      */
    ["com.affine.rootAppSidebar.organize.folder.new-doc"](): string;
    /**
      * `Add docs`
      */
    ["com.affine.rootAppSidebar.organize.folder.add-docs"](): string;
    /**
      * `Add others`
      */
    ["com.affine.rootAppSidebar.organize.folder.add-others"](): string;
    /**
      * `Add tags`
      */
    ["com.affine.rootAppSidebar.organize.folder.add-tags"](): string;
    /**
      * `Create a subfolder`
      */
    ["com.affine.rootAppSidebar.organize.folder.create-subfolder"](): string;
    /**
      * `New folder`
      */
    ["com.affine.rootAppSidebar.organize.new-folders"](): string;
    /**
      * `Only folder can be placed on here`
      */
    ["com.affine.rootAppSidebar.organize.root-folder-only"](): string;
    /**
      * `Add Folder`
      */
    ["com.affine.rootAppSidebar.organize.add-folder"](): string;
    /**
      * `New Collection`
      */
    ["com.affine.rootAppSidebar.collection.new"](): string;
    /**
      * `Others`
      */
    ["com.affine.rootAppSidebar.others"](): string;
    /**
      * `Only doc can be placed on here`
      */
    ["com.affine.rootAppSidebar.tag.doc-only"](): string;
    /**
      * `Tags`
      */
    ["com.affine.rootAppSidebar.tags"](): string;
    /**
      * `No tags`
      */
    ["com.affine.rootAppSidebar.tags.empty"](): string;
    /**
      * `New tag`
      */
    ["com.affine.rootAppSidebar.tags.new-tag"](): string;
    /**
      * `No docs`
      */
    ["com.affine.rootAppSidebar.tags.no-doc"](): string;
    /**
      * `Drag to resize`
      */
    ["com.affine.rootAppSidebar.resize-handle.tooltip.drag"](): string;
    /**
      * `Click to collapse`
      */
    ["com.affine.rootAppSidebar.resize-handle.tooltip.click"](): string;
    /**
      * `Empty`
      */
    ["com.affine.selectPage.empty"](): string;
    /**
      * `Selected`
      */
    ["com.affine.selectPage.selected"](): string;
    /**
      * `Add include doc`
      */
    ["com.affine.selectPage.title"](): string;
    /**
      * `Search collections...`
      */
    ["com.affine.selector-collection.search.placeholder"](): string;
    /**
      * `Search tags...`
      */
    ["com.affine.selector-tag.search.placeholder"](): string;
    /**
      * `Cannot delete account`
      */
    ["com.affine.setting.account.delete.team-warning-title"](): string;
    /**
      * `You’re the owner of a team workspace. To delete your account, please delete the workspace or transfer ownership first.`
      */
    ["com.affine.setting.account.delete.team-warning-description"](): string;
    /**
      * `Delete your account?`
      */
    ["com.affine.setting.account.delete.confirm-title"](): string;
    /**
      * `Confirm your email`
      */
    ["com.affine.setting.account.delete.email-confirm-title"](): string;
    /**
      * `Please type your email to confirm`
      */
    ["com.affine.setting.account.delete.input-placeholder"](): string;
    /**
      * `Delete`
      */
    ["com.affine.setting.account.delete.confirm-button"](): string;
    /**
      * `Account deleted`
      */
    ["com.affine.setting.account.delete.success-title"](): string;
    /**
      * `Your account and server-side data have been deleted.`
      */
    ["com.affine.setting.account.delete.success-description-1"](): string;
    /**
      * `Local data can be deleted by uninstalling app and clearing browser data.`
      */
    ["com.affine.setting.account.delete.success-description-2"](): string;
    /**
      * `General`
      */
    ["com.affine.settingSidebar.settings.general"](): string;
    /**
      * `Workspace`
      */
    ["com.affine.settingSidebar.settings.workspace"](): string;
    /**
      * `Settings`
      */
    ["com.affine.settingSidebar.title"](): string;
    /**
      * `Appearance`
      */
    ["com.affine.settings.appearance"](): string;
    /**
      * `Links`
      */
    ["com.affine.setting.appearance.links"](): string;
    /**
      * `Open Atlas Wiki links`
      */
    ["com.affine.setting.appearance.open-in-app"](): string;
    /**
      * `You can choose to open the link in the desktop app or directly in the browser.`
      */
    ["com.affine.setting.appearance.open-in-app.hint"](): string;
    /**
      * `Ask me each time`
      */
    ["com.affine.setting.appearance.open-in-app.always-ask"](): string;
    /**
      * `Open links in desktop app`
      */
    ["com.affine.setting.appearance.open-in-app.open-in-desktop-app"](): string;
    /**
      * `Open links in browser`
      */
    ["com.affine.setting.appearance.open-in-app.open-in-web"](): string;
    /**
      * `Open Atlas Wiki links`
      */
    ["com.affine.setting.appearance.open-in-app.title"](): string;
    /**
      * `Editor`
      */
    ["com.affine.settings.editorSettings"](): string;
    /**
      * `Edgeless`
      */
    ["com.affine.settings.editorSettings.edgeless"](): string;
    /**
      * `Connector`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter"](): string;
    /**
      * `Border style`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.border-style"](): string;
    /**
      * `Border thickness`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.border-thickness"](): string;
    /**
      * `Color`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.color"](): string;
    /**
      * `Connector shape`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.connector-shape"](): string;
    /**
      * `Curve`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.connector-shape.curve"](): string;
    /**
      * `Elbowed`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.connector-shape.elbowed"](): string;
    /**
      * `Straight`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.connector-shape.straight"](): string;
    /**
      * `End endpoint`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.end-endpoint"](): string;
    /**
      * `Start endpoint`
      */
    ["com.affine.settings.editorSettings.edgeless.connecter.start-endpoint"](): string;
    /**
      * `Custom`
      */
    ["com.affine.settings.editorSettings.edgeless.custom"](): string;
    /**
      * `Mind Map`
      */
    ["com.affine.settings.editorSettings.edgeless.mind-map"](): string;
    /**
      * `Layout`
      */
    ["com.affine.settings.editorSettings.edgeless.mind-map.layout"](): string;
    /**
      * `Left`
      */
    ["com.affine.settings.editorSettings.edgeless.mind-map.layout.left"](): string;
    /**
      * `Radial`
      */
    ["com.affine.settings.editorSettings.edgeless.mind-map.layout.radial"](): string;
    /**
      * `Right`
      */
    ["com.affine.settings.editorSettings.edgeless.mind-map.layout.right"](): string;
    /**
      * `Note`
      */
    ["com.affine.settings.editorSettings.edgeless.note"](): string;
    /**
      * `Background`
      */
    ["com.affine.settings.editorSettings.edgeless.note.background"](): string;
    /**
      * `Border style`
      */
    ["com.affine.settings.editorSettings.edgeless.note.border"](): string;
    /**
      * `Border thickness`
      */
    ["com.affine.settings.editorSettings.edgeless.note.border-thickness"](): string;
    /**
      * `Dash`
      */
    ["com.affine.settings.editorSettings.edgeless.note.border.dash"](): string;
    /**
      * `None`
      */
    ["com.affine.settings.editorSettings.edgeless.note.border.none"](): string;
    /**
      * `Solid`
      */
    ["com.affine.settings.editorSettings.edgeless.note.border.solid"](): string;
    /**
      * `Corners`
      */
    ["com.affine.settings.editorSettings.edgeless.note.corners"](): string;
    /**
      * `Shadow style`
      */
    ["com.affine.settings.editorSettings.edgeless.note.shadow"](): string;
    /**
      * `Pen`
      */
    ["com.affine.settings.editorSettings.edgeless.pen"](): string;
    /**
      * `Color`
      */
    ["com.affine.settings.editorSettings.edgeless.pen.color"](): string;
    /**
      * `Thickness`
      */
    ["com.affine.settings.editorSettings.edgeless.pen.thickness"](): string;
    /**
      * `Shape`
      */
    ["com.affine.settings.editorSettings.edgeless.shape"](): string;
    /**
      * `Border color`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.border-color"](): string;
    /**
      * `Border style`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.border-style"](): string;
    /**
      * `Border thickness`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.border-thickness"](): string;
    /**
      * `Diamond`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.diamond"](): string;
    /**
      * `Ellipse`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.ellipse"](): string;
    /**
      * `Fill color`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.fill-color"](): string;
    /**
      * `Flow`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.flow"](): string;
    /**
      * `Font size`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.font-size"](): string;
    /**
      * `List`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.list"](): string;
    /**
      * `Rounded Rectangle`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.rounded-rectangle"](): string;
    /**
      * `Square`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.square"](): string;
    /**
      * `Text alignment`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.text-alignment"](): string;
    /**
      * `Text color`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.text-color"](): string;
    /**
      * `Triangle`
      */
    ["com.affine.settings.editorSettings.edgeless.shape.triangle"](): string;
    /**
      * `Frame`
      */
    ["com.affine.settings.editorSettings.edgeless.frame"](): string;
    /**
      * `Background`
      */
    ["com.affine.settings.editorSettings.edgeless.frame.background"](): string;
    /**
      * `Style`
      */
    ["com.affine.settings.editorSettings.edgeless.style"](): string;
    /**
      * `General`
      */
    ["com.affine.settings.editorSettings.edgeless.style.general"](): string;
    /**
      * `Scribbled`
      */
    ["com.affine.settings.editorSettings.edgeless.style.scribbled"](): string;
    /**
      * `Text`
      */
    ["com.affine.settings.editorSettings.edgeless.text"](): string;
    /**
      * `Alignment`
      */
    ["com.affine.settings.editorSettings.edgeless.text.alignment"](): string;
    /**
      * `Center`
      */
    ["com.affine.settings.editorSettings.edgeless.text.alignment.center"](): string;
    /**
      * `Left`
      */
    ["com.affine.settings.editorSettings.edgeless.text.alignment.left"](): string;
    /**
      * `Right`
      */
    ["com.affine.settings.editorSettings.edgeless.text.alignment.right"](): string;
    /**
      * `Text color`
      */
    ["com.affine.settings.editorSettings.edgeless.text.color"](): string;
    /**
      * `Font family`
      */
    ["com.affine.settings.editorSettings.edgeless.text.font-family"](): string;
    /**
      * `Font style`
      */
    ["com.affine.settings.editorSettings.edgeless.text.font-style"](): string;
    /**
      * `Font weight`
      */
    ["com.affine.settings.editorSettings.edgeless.text.font-weight"](): string;
    /**
      * `General`
      */
    ["com.affine.settings.editorSettings.general"](): string;
    /**
      * `Show line numbers in all code blocks by default.`
      */
    ["com.affine.settings.editorSettings.general.default-code-block.line-numbers.description"](): string;
    /**
      * `Show line numbers in code blocks`
      */
    ["com.affine.settings.editorSettings.general.default-code-block.line-numbers.title"](): string;
    /**
      * `Default mode for new doc.`
      */
    ["com.affine.settings.editorSettings.general.default-new-doc.description"](): string;
    /**
      * `New doc default mode`
      */
    ["com.affine.settings.editorSettings.general.default-new-doc.title"](): string;
    /**
      * `Auto-title new docs with current date`
      */
    ["com.affine.settings.editorSettings.general.auto-date-title.title"](): string;
    /**
      * `Automatically title blank new docs with today's date.`
      */
    ["com.affine.settings.editorSettings.general.auto-date-title.description"](): string;
    /**
      * `New doc date format`
      */
    ["com.affine.settings.editorSettings.general.auto-date-title.format.title"](): string;
    /**
      * `Choose the date format used for automatic new doc titles.`
      */
    ["com.affine.settings.editorSettings.general.auto-date-title.format.description"](): string;
    /**
      * `DD-MM-YYYY`
      */
    ["com.affine.settings.editorSettings.general.auto-date-title.format.dd-mm-yyyy"](): string;
    /**
      * `MM-DD-YYYY`
      */
    ["com.affine.settings.editorSettings.general.auto-date-title.format.mm-dd-yyyy"](): string;
    /**
      * `YYYY-MM-DD`
      */
    ["com.affine.settings.editorSettings.general.auto-date-title.format.yyyy-mm-dd"](): string;
    /**
      * `Journal style (localized)`
      */
    ["com.affine.settings.editorSettings.general.auto-date-title.format.journal"](): string;
    /**
      * `Display add icon option`
      */
    ["com.affine.settings.editorSettings.general.add-icon-option.title"](): string;
    /**
      * `Show or hide the add icon option for docs without an icon.`
      */
    ["com.affine.settings.editorSettings.general.add-icon-option.description"](): string;
    /**
      * `Customize your text experience.`
      */
    ["com.affine.settings.editorSettings.general.font-family.custom.description"](): string;
    /**
      * `Custom font family`
      */
    ["com.affine.settings.editorSettings.general.font-family.custom.title"](): string;
    /**
      * `Adjust the base font size for better readability.`
      */
    ["com.affine.settings.editorSettings.general.font-size.description"](): string;
    /**
      * `Font size`
      */
    ["com.affine.settings.editorSettings.general.font-size.title"](): string;
    /**
      * `Automatically detect and correct spelling errors.`
      */
    ["com.affine.settings.editorSettings.general.spell-check.description"](): string;
    /**
      * `Spell check`
      */
    ["com.affine.settings.editorSettings.general.spell-check.title"](): string;
    /**
      * `Page`
      */
    ["com.affine.settings.editorSettings.page"](): string;
    /**
      * `Middle click paste`
      */
    ["com.affine.settings.editorSettings.general.middle-click-paste.title"](): string;
    /**
      * `Enable default middle click paste behavior on Linux.`
      */
    ["com.affine.settings.editorSettings.general.middle-click-paste.description"](): string;
    /**
      * `Display bi-directional links on the doc.`
      */
    ["com.affine.settings.editorSettings.page.display-bi-link.description"](): string;
    /**
      * `Display bi-directional links`
      */
    ["com.affine.settings.editorSettings.page.display-bi-link.title"](): string;
    /**
      * `Display document information on the doc.`
      */
    ["com.affine.settings.editorSettings.page.display-doc-info.description"](): string;
    /**
      * `Display doc info`
      */
    ["com.affine.settings.editorSettings.page.display-doc-info.title"](): string;
    /**
      * `Default page width`
      */
    ["com.affine.settings.editorSettings.page.default-page-width.title"](): string;
    /**
      * `Set default width for new pages, individual pages can override.`
      */
    ["com.affine.settings.editorSettings.page.default-page-width.description"](): string;
    /**
      * `Standard`
      */
    ["com.affine.settings.editorSettings.page.default-page-width.standard"](): string;
    /**
      * `Full width`
      */
    ["com.affine.settings.editorSettings.page.default-page-width.full-width"](): string;
    /**
      * `Set edgeless default color scheme.`
      */
    ["com.affine.settings.editorSettings.page.edgeless-default-theme.description"](): string;
    /**
      * `Edgeless default theme`
      */
    ["com.affine.settings.editorSettings.page.edgeless-default-theme.title"](): string;
    /**
      * `Specified by current color mode`
      */
    ["com.affine.settings.editorSettings.page.edgeless-default-theme.specified"](): string;
    /**
      * `Scroll wheel zoom`
      */
    ["com.affine.settings.editorSettings.page.edgeless-scroll-wheel-zoom.title"](): string;
    /**
      * `Use the scroll wheel to zoom in and out.`
      */
    ["com.affine.settings.editorSettings.page.edgeless-scroll-wheel-zoom.description"](): string;
    /**
      * `Preferences`
      */
    ["com.affine.settings.editorSettings.preferences"](): string;
    /**
      * `You can export the entire preferences data for backup, and the exported data can be re-imported.`
      */
    ["com.affine.settings.editorSettings.preferences.export.description"](): string;
    /**
      * `Export Settings`
      */
    ["com.affine.settings.editorSettings.preferences.export.title"](): string;
    /**
      * `You can import previously exported preferences data for restoration.`
      */
    ["com.affine.settings.editorSettings.preferences.import.description"](): string;
    /**
      * `Import Settings`
      */
    ["com.affine.settings.editorSettings.preferences.import.title"](): string;
    /**
      * `Configure your own editor`
      */
    ["com.affine.settings.editorSettings.subtitle"](): string;
    /**
      * `Editor settings`
      */
    ["com.affine.settings.editorSettings.title"](): string;
    /**
      * `Ask me every time`
      */
    ["com.affine.settings.editorSettings.ask-me-every-time"](): string;
    /**
      * `Email`
      */
    ["com.affine.settings.email"](): string;
    /**
      * `Change email`
      */
    ["com.affine.settings.email.action.change"](): string;
    /**
      * `Verify email`
      */
    ["com.affine.settings.email.action.verify"](): string;
    /**
      * `Meetings`
      */
    ["com.affine.settings.meetings"](): string;
    /**
      * `Beyond Recording
    Your AI Meeting Assistant is Here`
      */
    ["com.affine.settings.meetings.setting.welcome"](): string;
    /**
      * `Native Audio Capture, No Bots Required - Direct from Your Mac to Meeting Intelligence.`
      */
    ["com.affine.settings.meetings.setting.prompt"](): string;
    /**
      * `Learn more`
      */
    ["com.affine.settings.meetings.setting.welcome.learn-more"](): string;
    /**
      * `Enable meeting notes`
      */
    ["com.affine.settings.meetings.enable.title"](): string;
    /**
      * `Meeting recording`
      */
    ["com.affine.settings.meetings.record.header"](): string;
    /**
      * `When meeting starts`
      */
    ["com.affine.settings.meetings.record.recording-mode"](): string;
    /**
      * `Choose the behavior when the meeting starts.`
      */
    ["com.affine.settings.meetings.record.recording-mode.description"](): string;
    /**
      * `Open saved recordings`
      */
    ["com.affine.settings.meetings.record.open-saved-file"](): string;
    /**
      * `Open the locally stored recording files.`
      */
    ["com.affine.settings.meetings.record.open-saved-file.description"](): string;
    /**
      * `Transcription with AI`
      */
    ["com.affine.settings.meetings.transcription.header"](): string;
    /**
      * `AI auto summary`
      */
    ["com.affine.settings.meetings.transcription.auto-summary"](): string;
    /**
      * `Automatically generate a summary of the meeting notes.`
      */
    ["com.affine.settings.meetings.transcription.auto-summary.description"](): string;
    /**
      * `AI auto todo list`
      */
    ["com.affine.settings.meetings.transcription.auto-todo"](): string;
    /**
      * `Automatically generate a todo list of the meeting notes.`
      */
    ["com.affine.settings.meetings.transcription.auto-todo.description"](): string;
    /**
      * `Privacy & Security`
      */
    ["com.affine.settings.meetings.privacy.header"](): string;
    /**
      * `Screen & System audio recording`
      */
    ["com.affine.settings.meetings.privacy.screen-system-audio-recording"](): string;
    /**
      * `The Meeting feature requires permission to be used.`
      */
    ["com.affine.settings.meetings.privacy.screen-system-audio-recording.description"](): string;
    /**
      * `Click to allow`
      */
    ["com.affine.settings.meetings.privacy.screen-system-audio-recording.permission-setting"](): string;
    /**
      * `Microphone`
      */
    ["com.affine.settings.meetings.privacy.microphone"](): string;
    /**
      * `The Meeting feature requires permission to be used.`
      */
    ["com.affine.settings.meetings.privacy.microphone.description"](): string;
    /**
      * `Click to allow`
      */
    ["com.affine.settings.meetings.privacy.microphone.permission-setting"](): string;
    /**
      * `Permission issues`
      */
    ["com.affine.settings.meetings.privacy.issues"](): string;
    /**
      * `Permissions are granted but the status isn't updated? Restart the app to refresh permissions.`
      */
    ["com.affine.settings.meetings.privacy.issues.description"](): string;
    /**
      * `Restart App`
      */
    ["com.affine.settings.meetings.privacy.issues.restart"](): string;
    /**
      * `Do nothing`
      */
    ["com.affine.settings.meetings.record.recording-mode.none"](): string;
    /**
      * `Auto start recording`
      */
    ["com.affine.settings.meetings.record.recording-mode.auto-start"](): string;
    /**
      * `Show a recording prompt`
      */
    ["com.affine.settings.meetings.record.recording-mode.prompt"](): string;
    /**
      * `Screen & System Audio Recording`
      */
    ["com.affine.settings.meetings.record.permission-modal.title"](): string;
    /**
      * `Atlas Wiki will generate meeting notes by recording your meetings. Authorization to "Screen & System Audio Recording" is necessary.`
      */
    ["com.affine.settings.meetings.record.permission-modal.description"](): string;
    /**
      * `Open System Settings`
      */
    ["com.affine.settings.meetings.record.permission-modal.open-setting"](): string;
    /**
      * `You can view current workspace's information here.`
      */
    ["com.affine.settings.workspace.description"](): string;
    /**
      * `Experimental features`
      */
    ["com.affine.settings.workspace.experimental-features"](): string;
    /**
      * `Get started`
      */
    ["com.affine.settings.workspace.experimental-features.get-started"](): string;
    /**
      * `Experimental features`
      */
    ["com.affine.settings.workspace.experimental-features.header.plugins"](): string;
    /**
      * `Some features available for early access`
      */
    ["com.affine.settings.workspace.experimental-features.header.subtitle"](): string;
    /**
      * `I am aware of the risks, and I am willing to continue to use it.`
      */
    ["com.affine.settings.workspace.experimental-features.prompt-disclaimer"](): string;
    /**
      * `Do you want to use features that are still experimental?`
      */
    ["com.affine.settings.workspace.experimental-features.prompt-header"](): string;
    /**
      * `You are about to enable an experimental feature. This feature is still in development and may contain errors or behave unpredictably. Please proceed with caution and at your own risk.`
      */
    ["com.affine.settings.workspace.experimental-features.prompt-warning"](): string;
    /**
      * `WARNING MESSAGE`
      */
    ["com.affine.settings.workspace.experimental-features.prompt-warning-title"](): string;
    /**
      * `Edgeless Text`
      */
    ["com.affine.settings.workspace.experimental-features.enable-edgeless-text.name"](): string;
    /**
      * `Enables edgeless text blocks.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-edgeless-text.description"](): string;
    /**
      * `Color Picker`
      */
    ["com.affine.settings.workspace.experimental-features.enable-color-picker.name"](): string;
    /**
      * `Enables color picker blocks.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-color-picker.description"](): string;
    /**
      * `Mind Map Import`
      */
    ["com.affine.settings.workspace.experimental-features.enable-mind-map-import.name"](): string;
    /**
      * `Enables mind map import.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-mind-map-import.description"](): string;
    /**
      * `Block Meta`
      */
    ["com.affine.settings.workspace.experimental-features.enable-block-meta.name"](): string;
    /**
      * `Once enabled, all blocks will have created time, updated time, created by and updated by.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-block-meta.description"](): string;
    /**
      * `Emoji Folder Icon`
      */
    ["com.affine.settings.workspace.experimental-features.enable-emoji-folder-icon.name"](): string;
    /**
      * `Once enabled, you can use an emoji as the folder icon. When the first character of the folder name is an emoji, it will be extracted and used as its icon.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-emoji-folder-icon.description"](): string;
    /**
      * `Emoji Doc Icon`
      */
    ["com.affine.settings.workspace.experimental-features.enable-emoji-doc-icon.name"](): string;
    /**
      * `Once enabled, you can use an emoji as the doc icon. When the first character of the doc name is an emoji, it will be extracted and used as its icon.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-emoji-doc-icon.description"](): string;
    /**
      * `Editor Settings`
      */
    ["com.affine.settings.workspace.experimental-features.enable-editor-settings.name"](): string;
    /**
      * `Enables editor settings.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-editor-settings.description"](): string;
    /**
      * `Theme Editor`
      */
    ["com.affine.settings.workspace.experimental-features.enable-theme-editor.name"](): string;
    /**
      * `Enables theme editor.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-theme-editor.description"](): string;
    /**
      * `Advanced block visibility control`
      */
    ["com.affine.settings.workspace.experimental-features.enable-advanced-block-visibility.name"](): string;
    /**
      * `To provide detailed control over which edgeless blocks are visible in page mode.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-advanced-block-visibility.description"](): string;
    /**
      * `Mobile Keyboard Toolbar`
      */
    ["com.affine.settings.workspace.experimental-features.enable-mobile-keyboard-toolbar.name"](): string;
    /**
      * `Enables the mobile keyboard toolbar.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-mobile-keyboard-toolbar.description"](): string;
    /**
      * `Mobile Linked Doc Widget`
      */
    ["com.affine.settings.workspace.experimental-features.enable-mobile-linked-doc-menu.name"](): string;
    /**
      * `Enables the mobile linked doc menu.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-mobile-linked-doc-menu.description"](): string;
    /**
      * `Enable Edgeless Editing`
      */
    ["com.affine.settings.workspace.experimental-features.enable-mobile-edgeless-editing.name"](): string;
    /**
      * `Once enabled, users can edit edgeless canvas.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-mobile-edgeless-editing.description"](): string;
    /**
      * `PDF embed preview`
      */
    ["com.affine.settings.workspace.experimental-features.enable-pdf-embed-preview.name"](): string;
    /**
      * `Once enabled, you can preview PDF in embed view.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-pdf-embed-preview.description"](): string;
    /**
      * `Editor RTL`
      */
    ["com.affine.settings.workspace.experimental-features.enable-editor-rtl.name"](): string;
    /**
      * `Once enabled, the editor will be displayed in RTL mode.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-editor-rtl.description"](): string;
    /**
      * `Edgeless scribbled style`
      */
    ["com.affine.settings.workspace.experimental-features.enable-edgeless-scribbled-style.name"](): string;
    /**
      * `Once enabled, you can use scribbled style in edgeless mode.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-edgeless-scribbled-style.description"](): string;
    /**
      * `Database block table view virtual scroll`
      */
    ["com.affine.settings.workspace.experimental-features.enable-table-virtual-scroll.name"](): string;
    /**
      * `Once enabled, switch table view to virtual scroll mode in Database Block.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-table-virtual-scroll.description"](): string;
    /**
      * `Adapter Panel`
      */
    ["com.affine.settings.workspace.experimental-features.enable-adapter-panel.name"](): string;
    /**
      * `Once enabled, you can preview adapter export content in the right side bar.`
      */
    ["com.affine.settings.workspace.experimental-features.enable-adapter-panel.description"](): string;
    /**
      * `Only an owner can edit the workspace avatar and name. Changes will be shown for everyone.`
      */
    ["com.affine.settings.workspace.not-owner"](): string;
    /**
      * `Preference`
      */
    ["com.affine.settings.workspace.preferences"](): string;
    /**
      * `Local`
      */
    ["com.affine.settings.workspace.state.local"](): string;
    /**
      * `Sync with Atlas Wiki Cloud`
      */
    ["com.affine.settings.workspace.state.sync-affine-cloud"](): string;
    /**
      * `Self-Hosted Server`
      */
    ["com.affine.settings.workspace.state.self-hosted"](): string;
    /**
      * `Joined Workspace`
      */
    ["com.affine.settings.workspace.state.joined"](): string;
    /**
      * `Available Offline`
      */
    ["com.affine.settings.workspace.state.available-offline"](): string;
    /**
      * `Published to Web`
      */
    ["com.affine.settings.workspace.state.published"](): string;
    /**
      * `Team Workspace`
      */
    ["com.affine.settings.workspace.state.team"](): string;
    /**
      * `Properties`
      */
    ["com.affine.settings.workspace.properties"](): string;
    /**
      * `Add property`
      */
    ["com.affine.settings.workspace.properties.add_property"](): string;
    /**
      * `Delete property`
      */
    ["com.affine.settings.workspace.properties.delete-property"](): string;
    /**
      * `Properties`
      */
    ["com.affine.settings.workspace.properties.header.title"](): string;
    /**
      * `You can view current workspace's storage and files here.`
      */
    ["com.affine.settings.workspace.storage.subtitle"](): string;
    /**
      * `Archived workspaces`
      */
    ["com.affine.settings.workspace.backup"](): string;
    /**
      * `Manage archived local workspace files`
      */
    ["com.affine.settings.workspace.backup.subtitle"](): string;
    /**
      * `No archived workspace files found`
      */
    ["com.affine.settings.workspace.backup.empty"](): string;
    /**
      * `Are you sure you want to delete this workspace. This action cannot be undone. Make sure you no longer need them before proceeding.`
      */
    ["com.affine.settings.workspace.backup.delete.warning"](): string;
    /**
      * `Workspace backup deleted successfully`
      */
    ["com.affine.settings.workspace.backup.delete.success"](): string;
    /**
      * `Workspace enabled successfully`
      */
    ["com.affine.settings.workspace.backup.import.success"](): string;
    /**
      * `Enable local workspace`
      */
    ["com.affine.settings.workspace.backup.import"](): string;
    /**
      * `Open`
      */
    ["com.affine.settings.workspace.backup.import.success.action"](): string;
    /**
      * `Deleted on {{date}} at {{time}}`
      */
    ["com.affine.settings.workspace.backup.delete-at"](options: Readonly<{
        date: string;
        time: string;
    }>): string;
    /**
      * `Copy Link`
      */
    ["com.affine.share-menu.copy"](): string;
    /**
      * `No access`
      */
    ["com.affine.share-menu.option.permission.no-access"](): string;
    /**
      * `Built with`
      */
    ["com.affine.share-page.footer.built-with"](): string;
    /**
      * `Empower your sharing with Atlas Wiki Cloud: One-click doc sharing`
      */
    ["com.affine.share-page.footer.description"](): string;
    /**
      * `Get started for free`
      */
    ["com.affine.share-page.footer.get-started"](): string;
    /**
      * `Use This Template`
      */
    ["com.affine.share-page.header.import-template"](): string;
    /**
      * `Login or Sign Up`
      */
    ["com.affine.share-page.header.login"](): string;
    /**
      * `Present`
      */
    ["com.affine.share-page.header.present"](): string;
    /**
      * `Edgeless`
      */
    ["com.affine.shortcutsTitle.edgeless"](): string;
    /**
      * `General`
      */
    ["com.affine.shortcutsTitle.general"](): string;
    /**
      * `Markdown syntax`
      */
    ["com.affine.shortcutsTitle.markdownSyntax"](): string;
    /**
      * `Page`
      */
    ["com.affine.shortcutsTitle.page"](): string;
    /**
      * `{{count}} doc`
    
      * - com.affine.tags.count_one: `{{count}} doc`
    
      * - com.affine.tags.count_other: `{{count}} docs`
    
      * - com.affine.tags.count_zero: `{{count}} doc`
      */
    ["com.affine.tags.count"](options: {
        readonly count: string | number | bigint;
    }): string;
    /**
      * `{{count}} doc`
      */
    ["com.affine.tags.count_one"](options: {
        readonly count: string | number | bigint;
    }): string;
    /**
      * `{{count}} docs`
      */
    ["com.affine.tags.count_other"](options: {
        readonly count: string | number | bigint;
    }): string;
    /**
      * `{{count}} doc`
      */
    ["com.affine.tags.count_zero"](options: {
        readonly count: string | number | bigint;
    }): string;
    /**
      * `Type tag name here...`
      */
    ["com.affine.tags.create-tag.placeholder"](): string;
    /**
      * `Tag already exists`
      */
    ["com.affine.tags.create-tag.toast.exist"](): string;
    /**
      * `Tag created`
      */
    ["com.affine.tags.create-tag.toast.success"](): string;
    /**
      * `Tag deleted`
      */
    ["com.affine.tags.delete-tags.toast"](): string;
    /**
      * `Tag updated`
      */
    ["com.affine.tags.edit-tag.toast.success"](): string;
    /**
      * `New tag`
      */
    ["com.affine.tags.empty.new-tag-button"](): string;
    /**
      * `Dark`
      */
    ["com.affine.themeSettings.dark"](): string;
    /**
      * `Light`
      */
    ["com.affine.themeSettings.light"](): string;
    /**
      * `System`
      */
    ["com.affine.themeSettings.system"](): string;
    /**
      * `Auto`
      */
    ["com.affine.themeSettings.auto"](): string;
    /**
      * `now`
      */
    ["com.affine.time.now"](): string;
    /**
      * `this month`
      */
    ["com.affine.time.this-mouth"](): string;
    /**
      * `this week`
      */
    ["com.affine.time.this-week"](): string;
    /**
      * `this year`
      */
    ["com.affine.time.this-year"](): string;
    /**
      * `today`
      */
    ["com.affine.time.today"](): string;
    /**
      * `Added to favourites`
      */
    ["com.affine.toastMessage.addedFavorites"](): string;
    /**
      * `Edgeless mode`
      */
    ["com.affine.toastMessage.edgelessMode"](): string;
    /**
      * `Moved to trash`
      */
    ["com.affine.toastMessage.movedTrash"](): string;
    /**
      * `Page Mode`
      */
    ["com.affine.toastMessage.pageMode"](): string;
    /**
      * `Default mode has changed`
      */
    ["com.affine.toastMessage.defaultMode.page.title"](): string;
    /**
      * `The default mode for this document has been changed to Page mode`
      */
    ["com.affine.toastMessage.defaultMode.page.message"](): string;
    /**
      * `Default mode has changed`
      */
    ["com.affine.toastMessage.defaultMode.edgeless.title"](): string;
    /**
      * `The default mode for this document has been changed to Edgeless mode`
      */
    ["com.affine.toastMessage.defaultMode.edgeless.message"](): string;
    /**
      * `Permanently deleted`
      */
    ["com.affine.toastMessage.permanentlyDeleted"](): string;
    /**
      * `Removed from favourites`
      */
    ["com.affine.toastMessage.removedFavorites"](): string;
    /**
      * `Successfully renamed`
      */
    ["com.affine.toastMessage.rename"](): string;
    /**
      * `{{title}} restored`
      */
    ["com.affine.toastMessage.restored"](options: {
        readonly title: string;
    }): string;
    /**
      * `Today`
      */
    ["com.affine.today"](): string;
    /**
      * `Tomorrow`
      */
    ["com.affine.tomorrow"](): string;
    /**
      * `Last {{weekday}}`
      */
    ["com.affine.last-week"](options: {
        readonly weekday: string;
    }): string;
    /**
      * `Next {{weekday}}`
      */
    ["com.affine.next-week"](options: {
        readonly weekday: string;
    }): string;
    /**
      * `Limited to view-only on mobile.`
      */
    ["com.affine.top-tip.mobile"](): string;
    /**
      * `Delete`
      */
    ["com.affine.trashOperation.delete"](): string;
    /**
      * `Once deleted, you can't undo this action. Do you confirm?`
      */
    ["com.affine.trashOperation.delete.description"](): string;
    /**
      * `Permanently delete`
      */
    ["com.affine.trashOperation.delete.title"](): string;
    /**
      * `Once deleted, you can't undo this action. Do you confirm?`
      */
    ["com.affine.trashOperation.deleteDescription"](): string;
    /**
      * `Delete permanently`
      */
    ["com.affine.trashOperation.deletePermanently"](): string;
    /**
      * `Restore it`
      */
    ["com.affine.trashOperation.restoreIt"](): string;
    /**
      * `Close`
      */
    ["com.affine.workbench.split-view-menu.close"](): string;
    /**
      * `Solo view`
      */
    ["com.affine.workbench.split-view-menu.keep-this-one"](): string;
    /**
      * `Move left`
      */
    ["com.affine.workbench.split-view-menu.move-left"](): string;
    /**
      * `Move right`
      */
    ["com.affine.workbench.split-view-menu.move-right"](): string;
    /**
      * `Open in split view`
      */
    ["com.affine.workbench.split-view.page-menu-open"](): string;
    /**
      * `Open in new tab`
      */
    ["com.affine.workbench.tab.page-menu-open"](): string;
    /**
      * `Sign out`
      */
    ["com.affine.workspace.cloud.account.logout"](): string;
    /**
      * `Failed to turn on Atlas Wiki Sync. Please try again.`
      */
    ["com.affine.workspace.enable-cloud.failed"](): string;
    /**
      * `Import workspace`
      */
    ["com.affine.workspace.local.import"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.workspaceDelete.button.cancel"](): string;
    /**
      * `Delete`
      */
    ["com.affine.workspaceDelete.button.delete"](): string;
    /**
      * `Please type workspace name to confirm`
      */
    ["com.affine.workspaceDelete.placeholder"](): string;
    /**
      * `Delete workspace`
      */
    ["com.affine.workspaceDelete.title"](): string;
    /**
      * `Create workspace`
      */
    ["com.affine.workspaceList.addWorkspace.create"](): string;
    /**
      * `Create synced workspace`
      */
    ["com.affine.workspaceList.addWorkspace.create-cloud"](): string;
    /**
      * `Local storage`
      */
    ["com.affine.workspaceList.workspaceListType.local"](): string;
    /**
      * `All docs`
      */
    ["com.affine.workspaceSubPath.all"](): string;
    /**
      * `Trash`
      */
    ["com.affine.workspaceSubPath.trash"](): string;
    /**
      * `Write with a blank page`
      */
    ["com.affine.write_with_a_blank_page"](): string;
    /**
      * `Yesterday`
      */
    ["com.affine.yesterday"](): string;
    /**
      * `Inactive member`
      */
    ["com.affine.inactive-member"](): string;
    /**
      * `Inactive workspace`
      */
    ["com.affine.inactive-workspace"](): string;
    /**
      * `Display Properties`
      */
    ["com.affine.all-docs.display.properties"](): string;
    /**
      * `List view options`
      */
    ["com.affine.all-docs.display.list-view"](): string;
    /**
      * `Icon`
      */
    ["com.affine.all-docs.display.list-view.icon"](): string;
    /**
      * `Body`
      */
    ["com.affine.all-docs.display.list-view.body"](): string;
    /**
      * `Quick actions`
      */
    ["com.affine.all-docs.quick-actions"](): string;
    /**
      * `Favourite`
      */
    ["com.affine.all-docs.quick-action.favorite"](): string;
    /**
      * `Move to trash`
      */
    ["com.affine.all-docs.quick-action.trash"](): string;
    /**
      * `Open in split view`
      */
    ["com.affine.all-docs.quick-action.split"](): string;
    /**
      * `Open in new tab`
      */
    ["com.affine.all-docs.quick-action.tab"](): string;
    /**
      * `Select checkbox`
      */
    ["com.affine.all-docs.quick-action.select"](): string;
    /**
      * `Delete permanently`
      */
    ["com.affine.all-docs.quick-action.delete-permanently"](): string;
    /**
      * `Restore`
      */
    ["com.affine.all-docs.quick-action.restore"](): string;
    /**
      * `All`
      */
    ["com.affine.all-docs.pinned-collection.all"](): string;
    /**
      * `Edit collection rules`
      */
    ["com.affine.all-docs.pinned-collection.edit"](): string;
    /**
      * `Template`
      */
    ["com.affine.all-docs.group.is-template"](): string;
    /**
      * `Not Template`
      */
    ["com.affine.all-docs.group.is-not-template"](): string;
    /**
      * `Journal`
      */
    ["com.affine.all-docs.group.is-journal"](): string;
    /**
      * `Not Journal`
      */
    ["com.affine.all-docs.group.is-not-journal"](): string;
    /**
      * `Checked`
      */
    ["com.affine.all-docs.group.is-checked"](): string;
    /**
      * `Unchecked`
      */
    ["com.affine.all-docs.group.is-not-checked"](): string;
    /**
      * `Never updated`
      */
    ["com.affine.all-docs.group.updated-at.never-updated"](): string;
    /**
      * `core`
      */
    core(): string;
    /**
      * `Dark`
      */
    dark(): string;
    /**
      * `invited you to join`
      */
    ["invited you to join"](): string;
    /**
      * `Light`
      */
    light(): string;
    /**
      * `Others`
      */
    others(): string;
    /**
      * `System`
      */
    system(): string;
    /**
      * `unnamed`
      */
    unnamed(): string;
    /**
      * `Please upgrade to the latest version of Chrome for the best experience.`
      */
    upgradeBrowser(): string;
    /**
      * `Workspace properties`
      */
    ["com.affine.workspace.properties"](): string;
    /**
      * `Rename to "{{name}}"`
      */
    ["com.affine.m.rename-to"](options: {
        readonly name: string;
    }): string;
    /**
      * `Rename`
      */
    ["com.affine.m.explorer.folder.rename"](): string;
    /**
      * `Create Folder`
      */
    ["com.affine.m.explorer.folder.new-dialog-title"](): string;
    /**
      * `Organize`
      */
    ["com.affine.m.explorer.folder.root"](): string;
    /**
      * `Create a folder in the {{parent}}.`
      */
    ["com.affine.m.explorer.folder.new-tip-empty"](options: {
        readonly parent: string;
    }): string;
    /**
      * `Create "{{value}}" in the {{parent}}.`
      */
    ["com.affine.m.explorer.folder.new-tip-not-empty"](options: Readonly<{
        value: string;
        parent: string;
    }>): string;
    /**
      * `Done`
      */
    ["com.affine.m.explorer.folder.rename-confirm"](): string;
    /**
      * `Rename Tag`
      */
    ["com.affine.m.explorer.tag.rename-menu-title"](): string;
    /**
      * `Create Tag`
      */
    ["com.affine.m.explorer.tag.new-dialog-title"](): string;
    /**
      * `Done`
      */
    ["com.affine.m.explorer.tag.rename-confirm"](): string;
    /**
      * `Create a tag in this workspace.`
      */
    ["com.affine.m.explorer.tag.new-tip-empty"](): string;
    /**
      * `Create "{{value}}" tag in this workspace.`
      */
    ["com.affine.m.explorer.tag.new-tip-not-empty"](options: {
        readonly value: string;
    }): string;
    /**
      * `Manage Doc(s)`
      */
    ["com.affine.m.explorer.tag.manage-docs"](): string;
    /**
      * `Rename`
      */
    ["com.affine.m.explorer.collection.rename"](): string;
    /**
      * `Rename Collection`
      */
    ["com.affine.m.explorer.collection.rename-menu-title"](): string;
    /**
      * `Create Collection`
      */
    ["com.affine.m.explorer.collection.new-dialog-title"](): string;
    /**
      * `No documents yet`
      */
    ["com.affine.m.explorer.empty.docs.title"](): string;
    /**
      * `Create your first document to start capturing ideas and organizing knowledge.`
      */
    ["com.affine.m.explorer.empty.docs.description"](): string;
    /**
      * `New Document`
      */
    ["com.affine.m.explorer.empty.docs.action"](): string;
    /**
      * `No collections yet`
      */
    ["com.affine.m.explorer.empty.collections.title"](): string;
    /**
      * `Create a collection to organize related content in one place.`
      */
    ["com.affine.m.explorer.empty.collections.description"](): string;
    /**
      * `New Collection`
      */
    ["com.affine.m.explorer.empty.collections.action"](): string;
    /**
      * `No tags yet`
      */
    ["com.affine.m.explorer.empty.tags.title"](): string;
    /**
      * `Add tags to your documents for easier organization and discovery.`
      */
    ["com.affine.m.explorer.empty.tags.description"](): string;
    /**
      * `New Tag`
      */
    ["com.affine.m.explorer.empty.tags.action"](): string;
    /**
      * `Rename`
      */
    ["com.affine.m.explorer.doc.rename"](): string;
    /**
      * `Doc`
      */
    ["com.affine.m.selector.type-doc"](): string;
    /**
      * `Tag`
      */
    ["com.affine.m.selector.type-tag"](): string;
    /**
      * `Collection`
      */
    ["com.affine.m.selector.type-collection"](): string;
    /**
      * `Tag`
      */
    ["com.affine.m.selector.where-tag"](): string;
    /**
      * `Apply`
      */
    ["com.affine.m.selector.confirm-default"](): string;
    /**
      * `Manage {{type}}(s)`
      */
    ["com.affine.m.selector.title"](options: {
        readonly type: string;
    }): string;
    /**
      * `{{total}} item(s)`
      */
    ["com.affine.m.selector.info-total"](options: {
        readonly total: string;
    }): string;
    /**
      * `Add {{count}} {{type}}(s)`
      */
    ["com.affine.m.selector.info-added"](options: Readonly<{
        count: string;
        type: string;
    }>): string;
    /**
      * `Remove {{count}} {{type}}(s)`
      */
    ["com.affine.m.selector.info-removed"](options: Readonly<{
        count: string;
        type: string;
    }>): string;
    /**
      * `Remove items`
      */
    ["com.affine.m.selector.remove-warning.title"](): string;
    /**
      * `You unchecked {{type}} that already exist in the current {{where}}, which means you will remove them from this {{where}}. The item will not be deleted.`
      */
    ["com.affine.m.selector.remove-warning.message"](options: Readonly<{
        type: string;
        where: string;
    }>): string;
    /**
      * `Do not ask again`
      */
    ["com.affine.m.selector.remove-warning.confirm"](): string;
    /**
      * `Cancel`
      */
    ["com.affine.m.selector.remove-warning.cancel"](): string;
    /**
      * `Today's activity`
      */
    ["com.affine.m.selector.journal-menu.today-activity"](): string;
    /**
      * `Duplicate Entries in Today's Journal`
      */
    ["com.affine.m.selector.journal-menu.conflicts"](): string;
    /**
      * `Unable to preview this file`
      */
    ["com.affine.attachment.preview.error.title"](): string;
    /**
      * `file type not supported.`
      */
    ["com.affine.attachment.preview.error.subtitle"](): string;
    /**
      * `Failed to render page.`
      */
    ["com.affine.pdf.page.render.error"](): string;
    /**
      * `Duplicate Entries in Today's Journal`
      */
    ["com.affine.editor.journal-conflict.title"](): string;
    /**
      * `Search for "{{query}}"`
      */
    ["com.affine.editor.at-menu.link-to-doc"](options: {
        readonly query: string;
    }): string;
    /**
      * `Recent`
      */
    ["com.affine.editor.at-menu.recent-docs"](): string;
    /**
      * `Tags`
      */
    ["com.affine.editor.at-menu.tags"](): string;
    /**
      * `Collections`
      */
    ["com.affine.editor.at-menu.collections"](): string;
    /**
      * `New`
      */
    ["com.affine.editor.at-menu.new-doc"](): string;
    /**
      * `New "{{name}}" page`
      */
    ["com.affine.editor.at-menu.create-page"](options: {
        readonly name: string;
    }): string;
    /**
      * `New "{{name}}" edgeless`
      */
    ["com.affine.editor.at-menu.create-edgeless"](options: {
        readonly name: string;
    }): string;
    /**
      * `Import`
      */
    ["com.affine.editor.at-menu.import"](): string;
    /**
      * `{{count}} more docs`
      */
    ["com.affine.editor.at-menu.more-docs-hint"](options: {
        readonly count: string;
    }): string;
    /**
      * `{{count}} more members`
      */
    ["com.affine.editor.at-menu.more-members-hint"](options: {
        readonly count: string;
    }): string;
    /**
      * `Journal`
      */
    ["com.affine.editor.at-menu.journal"](): string;
    /**
      * `Select a specific date`
      */
    ["com.affine.editor.at-menu.date-picker"](): string;
    /**
      * `Mention Members`
      */
    ["com.affine.editor.at-menu.mention-members"](): string;
    /**
      * `Member not notified`
      */
    ["com.affine.editor.at-menu.member-not-notified"](): string;
    /**
      * `This member does not have access to this doc, they are not notified.`
      */
    ["com.affine.editor.at-menu.member-not-notified-message"](): string;
    /**
      * `Invited and notified`
      */
    ["com.affine.editor.at-menu.invited-and-notified"](): string;
    /**
      * `Access needed`
      */
    ["com.affine.editor.at-menu.access-needed"](): string;
    /**
      * `{{username}} does not have access to this doc, do you want to invite and notify them?`
      */
    ["com.affine.editor.at-menu.access-needed-message"](options: {
        readonly username: string;
    }): string;
    /**
      * `Show`
      */
    ["com.affine.editor.bi-directional-link-panel.show"](): string;
    /**
      * `Hide`
      */
    ["com.affine.editor.bi-directional-link-panel.hide"](): string;
    /**
      * `Fold page block`
      */
    ["com.affine.editor.edgeless-note-header.fold-page-block"](): string;
    /**
      * `Open in Page`
      */
    ["com.affine.editor.edgeless-note-header.open-in-page"](): string;
    /**
      * `Fold`
      */
    ["com.affine.editor.edgeless-embed-synced-doc-header.fold"](): string;
    /**
      * `Unfold`
      */
    ["com.affine.editor.edgeless-embed-synced-doc-header.unfold"](): string;
    /**
      * `Open`
      */
    ["com.affine.editor.edgeless-embed-synced-doc-header.open"](): string;
    /**
      * `Journal`
      */
    ["com.affine.cmdk.affine.category.affine.journal"](): string;
    /**
      * `Select a specific date`
      */
    ["com.affine.cmdk.affine.category.affine.date-picker"](): string;
    /**
      * `Delete Server`
      */
    ["com.affine.server.delete"](): string;
    /**
      * `Start`
      */
    ["com.affine.page-starter-bar.start"](): string;
    /**
      * `Template`
      */
    ["com.affine.page-starter-bar.template"](): string;
    /**
      * `Edgeless`
      */
    ["com.affine.page-starter-bar.edgeless"](): string;
    /**
      * `Unsupported message`
      */
    ["com.affine.notification.unsupported"](): string;
    /**
      * `What are your thoughts?`
      */
    ["com.affine.notification.comment-prompt"](): string;
    /**
      * `No new notifications`
      */
    ["com.affine.notification.empty"](): string;
    /**
      * `Loading more...`
      */
    ["com.affine.notification.loading-more"](): string;
    /**
      * `You'll be notified here for @mentions and workspace invites.`
      */
    ["com.affine.notification.empty.description"](): string;
    /**
      * `Open workspace`
      */
    ["com.affine.notification.invitation-review-approved.open-workspace"](): string;
    /**
      * `Accept & Join`
      */
    ["com.affine.notification.invitation.accept"](): string;
    /**
      * `Delete all notifications`
      */
    ["com.affine.notification.delete-all"](): string;
    /**
      * `Tips`
      */
    tips(): string;
    /**
      * `Template`
      */
    Template(): string;
    /**
      * `Delete Template`
      */
    ["com.affine.template-list.delete"](): string;
    /**
      * `No template`
      */
    ["com.affine.template-list.empty"](): string;
    /**
      * `Create new template`
      */
    ["com.affine.template-list.create-new"](): string;
    /**
      * `Set a Template for the Journal`
      */
    ["com.affine.template-journal-onboarding.title"](): string;
    /**
      * `Select`
      */
    ["com.affine.template-journal-onboarding.select"](): string;
    /**
      * `My Templates`
      */
    ["com.affine.settings.workspace.template.title"](): string;
    /**
      * `Template for journal`
      */
    ["com.affine.settings.workspace.template.journal"](): string;
    /**
      * `Select a template for your journal`
      */
    ["com.affine.settings.workspace.template.journal-desc"](): string;
    /**
      * `Keep empty`
      */
    ["com.affine.settings.workspace.template.keep-empty"](): string;
    /**
      * `New doc with template`
      */
    ["com.affine.settings.workspace.template.page"](): string;
    /**
      * `New docs will use the specified template, ignoring default settings.`
      */
    ["com.affine.settings.workspace.template.page-desc"](): string;
    /**
      * `Template for new doc`
      */
    ["com.affine.settings.workspace.template.page-select"](): string;
    /**
      * `Remove template`
      */
    ["com.affine.settings.workspace.template.remove"](): string;
    /**
      * `You don't have permission to do this`
      */
    ["com.affine.no-permission"](): string;
    /**
      * `Unused blobs`
      */
    ["com.affine.settings.workspace.storage.unused-blobs"](): string;
    /**
      * `No unused blobs`
      */
    ["com.affine.settings.workspace.storage.unused-blobs.empty"](): string;
    /**
      * `Selected`
      */
    ["com.affine.settings.workspace.storage.unused-blobs.selected"](): string;
    /**
      * `Delete blob files`
      */
    ["com.affine.settings.workspace.storage.unused-blobs.delete.title"](): string;
    /**
      * `Are you sure you want to delete these blob files? This action cannot be undone. Make sure you no longer need them before proceeding.`
      */
    ["com.affine.settings.workspace.storage.unused-blobs.delete.warning"](): string;
    /**
      * `Some blob files could not be deleted. Failed items remain selected.`
      */
    ["com.affine.settings.workspace.storage.unused-blobs.delete.failed"](): string;
    /**
      * `Join Failed`
      */
    ["com.affine.fail-to-join-workspace.title"](): string;
    /**
      * `This invitation is for another account`
      */
    ["com.affine.invitation.account-mismatch.title"](): string;
    /**
      * `You're signed in with an account that wasn't invited. Sign in with the account that received this invitation to continue.`
      */
    ["com.affine.invitation.account-mismatch.description"](): string;
    /**
      * `Sign in with another account`
      */
    ["com.affine.invitation.account-mismatch.switch-account"](): string;
    /**
      * `Back to Atlas Wiki`
      */
    ["com.affine.invitation.account-mismatch.back-to-affine"](): string;
    /**
      * `Please contact your workspace owner to add more seats.`
      */
    ["com.affine.fail-to-join-workspace.description-2"](): string;
    /**
      * `Request to join`
      */
    ["com.affine.request-to-join-workspace.button"](): string;
    /**
      * `Request Sent successfully`
      */
    ["com.affine.sent-request-to-join-workspace.title"](): string;
    /**
      * `Request failed to send`
      */
    ["com.affine.failed-to-send-request.title"](): string;
    /**
      * `Readwise`
      */
    ["com.affine.integration.name.readwise"](): string;
    /**
      * `Integrations`
      */
    ["com.affine.integration.integrations"](): string;
    /**
      * `Readwise`
      */
    ["com.affine.integration.readwise.name"](): string;
    /**
      * `Author`
      */
    ["com.affine.integration.readwise-prop.author"](): string;
    /**
      * `Source`
      */
    ["com.affine.integration.readwise-prop.source"](): string;
    /**
      * `Created`
      */
    ["com.affine.integration.readwise-prop.created"](): string;
    /**
      * `Updated`
      */
    ["com.affine.integration.readwise-prop.updated"](): string;
    /**
      * `Integration properties`
      */
    ["com.affine.integration.properties"](): string;
    /**
      * `All day`
      */
    ["com.affine.integration.calendar.all-day"](): string;
    /**
      * `New doc`
      */
    ["com.affine.integration.calendar.new-doc"](): string;
    /**
      * `No journal page found for {{date}}. Please create a journal page first.`
      */
    ["com.affine.integration.calendar.no-journal"](options: {
        readonly date: string;
    }): string;
    /**
      * `Transcription failed`
      */
    ["com.affine.audio.transcription-failed"](): string;
    /**
      * `Audio activity`
      */
    ["com.affine.recording.new"](): string;
    /**
      * `Importing...`
      */
    ["com.affine.recording.importing.prompt"](): string;
    /**
      * `Finished`
      */
    ["com.affine.recording.success.prompt"](): string;
    /**
      * `Open app`
      */
    ["com.affine.recording.success.button"](): string;
    /**
      * `Failed to save`
      */
    ["com.affine.recording.failed.prompt"](): string;
    /**
      * `Open file`
      */
    ["com.affine.recording.failed.button"](): string;
    /**
      * `{{appName}}'s audio`
      */
    ["com.affine.recording.recording"](options: {
        readonly appName: string;
    }): string;
    /**
      * `Audio recording`
      */
    ["com.affine.recording.recording.unnamed"](): string;
    /**
      * `Start`
      */
    ["com.affine.recording.start"](): string;
    /**
      * `Dismiss`
      */
    ["com.affine.recording.dismiss"](): string;
    /**
      * `Stop`
      */
    ["com.affine.recording.stop"](): string;
    /**
      * `Migrate Data to Enhance User Experience`
      */
    ["com.affine.migration-all-docs-notification.header"](): string;
    /**
      * `We are updating the local data to facilitate the recording and filtering of created by and Last edited by information. Please click the “Migrate Data” button and ensure a stable network connection during the process.`
      */
    ["com.affine.migration-all-docs-notification.desc"](): string;
    /**
      * `Migration failed: {{errorMessage}}`
      */
    ["com.affine.migration-all-docs-notification.error"](options: {
        readonly errorMessage: string;
    }): string;
    /**
      * `Migrate data`
      */
    ["com.affine.migration-all-docs-notification.button"](): string;
    /**
      * `Comments`
      */
    ["com.affine.comment.comments"](): string;
    /**
      * `No comments yet, select content to add comment to`
      */
    ["com.affine.comment.no-comments"](): string;
    /**
      * `Delete the thread?`
      */
    ["com.affine.comment.delete.confirm.title"](): string;
    /**
      * `All comments will also be deleted, and this action cannot be undone.`
      */
    ["com.affine.comment.delete.confirm.description"](): string;
    /**
      * `Delete this reply?`
      */
    ["com.affine.comment.reply.delete.confirm.title"](): string;
    /**
      * `Delete this reply? This action cannot be undone.`
      */
    ["com.affine.comment.reply.delete.confirm.description"](): string;
    /**
      * `Show {{count}} more replies`
      */
    ["com.affine.comment.reply.show-more"](options: {
        readonly count: string;
    }): string;
    /**
      * `Show resolved comments`
      */
    ["com.affine.comment.filter.show-resolved"](): string;
    /**
      * `Only my replies and mentions`
      */
    ["com.affine.comment.filter.only-my-replies"](): string;
    /**
      * `Only current mode`
      */
    ["com.affine.comment.filter.only-current-mode"](): string;
    /**
      * `Reply`
      */
    ["com.affine.comment.reply"](): string;
    /**
      * `Copy link`
      */
    ["com.affine.comment.copy-link"](): string;
    /**
      * `Copy`
      */
    ["com.affine.context-menu.copy"](): string;
    /**
      * `Paste`
      */
    ["com.affine.context-menu.paste"](): string;
    /**
      * `Cut`
      */
    ["com.affine.context-menu.cut"](): string;
    /**
      * `Add icon`
      */
    ["com.affine.docIconPicker.placeholder"](): string;
    /**
      * `Devices`
      */
    ["com.affine.settings.devices.title"](): string;
    /**
      * `current`
      */
    ["com.affine.settings.devices.current"](): string;
    /**
      * `Last used {{time}}`
      */
    ["com.affine.settings.devices.last-used"](options: {
        readonly time: string;
    }): string;
    /**
      * `Sign out`
      */
    ["com.affine.settings.devices.sign-out"](): string;
    /**
      * `Sign out all devices`
      */
    ["com.affine.settings.devices.sign-out-all"](): string;
    /**
      * `Sign out {{device}}?`
      */
    ["com.affine.settings.devices.confirm"](options: {
        readonly device: string;
    }): string;
    /**
      * `Sign out every device?`
      */
    ["com.affine.settings.devices.confirm-all"](): string;
    /**
      * `Failed to load devices`
      */
    ["com.affine.settings.devices.load-failed"](): string;
    /**
      * `Failed to sign out device`
      */
    ["com.affine.settings.devices.sign-out-failed"](): string;
    /**
      * `Failed to sign out devices`
      */
    ["com.affine.settings.devices.sign-out-all-failed"](): string;
    /**
      * `Real-time connection failed`
      */
    ["com.affine.realtime.connection-error.title"](): string;
    /**
      * `The real-time connection could not authenticate your session. Sign in again if the problem continues.`
      */
    ["com.affine.realtime.connection-error.authentication"](): string;
    /**
      * `The server cannot be reached. Check your network connection and server proxy.`
      */
    ["com.affine.realtime.connection-error.network"](): string;
    /**
      * `The server rejected the real-time request. Try again later.`
      */
    ["com.affine.realtime.connection-error.server"](): string;
    /**
      * `The server did not respond in time. Atlas Wiki will keep trying to reconnect.`
      */
    ["com.affine.realtime.connection-error.timeout"](): string;
    /**
      * `An internal error occurred.`
      */
    ["error.INTERNAL_SERVER_ERROR"](): string;
    /**
      * `Network error.`
      */
    ["error.NETWORK_ERROR"](): string;
    /**
      * `Too many requests.`
      */
    ["error.TOO_MANY_REQUEST"](): string;
    /**
      * `Resource not found.`
      */
    ["error.NOT_FOUND"](): string;
    /**
      * `Bad request.`
      */
    ["error.BAD_REQUEST"](): string;
    /**
      * `GraphQL bad request, code: {{code}}, {{message}}`
      */
    ["error.GRAPHQL_BAD_REQUEST"](options: Readonly<{
        code: string;
        message: string;
    }>): string;
    /**
      * `HTTP request error, message: {{message}}`
      */
    ["error.HTTP_REQUEST_ERROR"](options: {
        readonly message: string;
    }): string;
    /**
      * `URL blocked by SSRF protection: {{reason}}`
      */
    ["error.SSRF_BLOCKED_ERROR"](options: {
        readonly reason: string;
    }): string;
    /**
      * `Response too large ({{receivedBytes}} bytes), limit is {{limitBytes}} bytes`
      */
    ["error.RESPONSE_TOO_LARGE_ERROR"](options: Readonly<{
        receivedBytes: string;
        limitBytes: string;
    }>): string;
    /**
      * `Email service is not configured.`
      */
    ["error.EMAIL_SERVICE_NOT_CONFIGURED"](): string;
    /**
      * `Image format not supported: {{format}}`
      */
    ["error.IMAGE_FORMAT_NOT_SUPPORTED"](options: {
        readonly format: string;
    }): string;
    /**
      * `Query is too long, max length is {{max}}.`
      */
    ["error.QUERY_TOO_LONG"](options: {
        readonly max: string;
    }): string;
    /**
      * `Validation error, errors: {{errors}}`
      */
    ["error.VALIDATION_ERROR"](options: {
        readonly errors: string;
    }): string;
    /**
      * `User not found.`
      */
    ["error.USER_NOT_FOUND"](): string;
    /**
      * `User avatar not found.`
      */
    ["error.USER_AVATAR_NOT_FOUND"](): string;
    /**
      * `This email has already been registered.`
      */
    ["error.EMAIL_ALREADY_USED"](): string;
    /**
      * `You are trying to update your account email to the same as the old one.`
      */
    ["error.SAME_EMAIL_PROVIDED"](): string;
    /**
      * `Wrong user email or password: {{email}}`
      */
    ["error.WRONG_SIGN_IN_CREDENTIALS"](options: {
        readonly email: string;
    }): string;
    /**
      * `Unknown authentication provider {{name}}.`
      */
    ["error.UNKNOWN_OAUTH_PROVIDER"](options: {
        readonly name: string;
    }): string;
    /**
      * `OAuth state expired, please try again.`
      */
    ["error.OAUTH_STATE_EXPIRED"](): string;
    /**
      * `Invalid callback state parameter.`
      */
    ["error.INVALID_OAUTH_CALLBACK_STATE"](): string;
    /**
      * `Invalid callback code parameter, provider response status: {{status}} and body: {{body}}.`
      */
    ["error.INVALID_OAUTH_CALLBACK_CODE"](options: Readonly<{
        status: string;
        body: string;
    }>): string;
    /**
      * `Invalid auth state. You might start the auth progress from another device.`
      */
    ["error.INVALID_AUTH_STATE"](): string;
    /**
      * `Missing query parameter `{{name}}`.`
      */
    ["error.MISSING_OAUTH_QUERY_PARAMETER"](options: {
        readonly name: string;
    }): string;
    /**
      * `The third-party account has already been connected to another user.`
      */
    ["error.OAUTH_ACCOUNT_ALREADY_CONNECTED"](): string;
    /**
      * `Invalid OAuth response: {{reason}}.`
      */
    ["error.INVALID_OAUTH_RESPONSE"](options: {
        readonly reason: string;
    }): string;
    /**
      * `An invalid email provided: {{email}}`
      */
    ["error.INVALID_EMAIL"](options: {
        readonly email: string;
    }): string;
    /**
      * `Password must be between {{min}} and {{max}} characters`
      */
    ["error.INVALID_PASSWORD_LENGTH"](options: Readonly<{
        min: string;
        max: string;
    }>): string;
    /**
      * `Password is required.`
      */
    ["error.PASSWORD_REQUIRED"](): string;
    /**
      * `You are trying to sign in by a different method than you signed up with.`
      */
    ["error.WRONG_SIGN_IN_METHOD"](): string;
    /**
      * `You are not allowed to sign up.`
      */
    ["error.SIGN_UP_FORBIDDEN"](): string;
    /**
      * `The email token provided is not found.`
      */
    ["error.EMAIL_TOKEN_NOT_FOUND"](): string;
    /**
      * `An invalid email token provided.`
      */
    ["error.INVALID_EMAIL_TOKEN"](): string;
    /**
      * `The link has expired.`
      */
    ["error.LINK_EXPIRED"](): string;
    /**
      * `You must sign in first to access this resource.`
      */
    ["error.AUTHENTICATION_REQUIRED"](): string;
    /**
      * `The access token has expired.`
      */
    ["error.ACCESS_TOKEN_EXPIRED"](): string;
    /**
      * `The access token is invalid.`
      */
    ["error.ACCESS_TOKEN_INVALID"](): string;
    /**
      * `The auth session has expired.`
      */
    ["error.AUTH_SESSION_EXPIRED"](): string;
    /**
      * `The auth session has been revoked.`
      */
    ["error.AUTH_SESSION_REVOKED"](): string;
    /**
      * `The refresh token is invalid.`
      */
    ["error.REFRESH_TOKEN_INVALID"](): string;
    /**
      * `The refresh token has already been used.`
      */
    ["error.REFRESH_TOKEN_REUSED"](): string;
    /**
      * `Auth session service is temporarily unavailable.`
      */
    ["error.AUTH_SESSION_TEMPORARILY_UNAVAILABLE"](): string;
    /**
      * `You are not allowed to perform this action.`
      */
    ["error.ACTION_FORBIDDEN"](): string;
    /**
      * `You do not have permission to access this resource.`
      */
    ["error.ACCESS_DENIED"](): string;
    /**
      * `You must verify your email before accessing this resource.`
      */
    ["error.EMAIL_VERIFICATION_REQUIRED"](): string;
    /**
      * `Space {{spaceId}} permission not found.`
      */
    ["error.WORKSPACE_PERMISSION_NOT_FOUND"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `Space {{spaceId}} not found.`
      */
    ["error.SPACE_NOT_FOUND"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `Member not found in Space {{spaceId}}.`
      */
    ["error.MEMBER_NOT_FOUND_IN_SPACE"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `You should join in Space {{spaceId}} before broadcasting messages.`
      */
    ["error.NOT_IN_SPACE"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `You have already joined in Space {{spaceId}}.`
      */
    ["error.ALREADY_IN_SPACE"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `You do not have permission to access Space {{spaceId}}.`
      */
    ["error.SPACE_ACCESS_DENIED"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `Permissions for Space {{spaceId}} changed during synchronization.`
      */
    ["error.SYNC_PERMISSION_GENERATION_CHANGED"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `Owner of Space {{spaceId}} not found.`
      */
    ["error.SPACE_OWNER_NOT_FOUND"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `Space should have only one owner.`
      */
    ["error.SPACE_SHOULD_HAVE_ONLY_ONE_OWNER"](): string;
    /**
      * `Owner can not leave the workspace.`
      */
    ["error.OWNER_CAN_NOT_LEAVE_WORKSPACE"](): string;
    /**
      * `You can not revoke your own permission.`
      */
    ["error.CAN_NOT_REVOKE_YOURSELF"](): string;
    /**
      * `Doc {{docId}} under Space {{spaceId}} not found.`
      */
    ["error.DOC_NOT_FOUND"](options: Readonly<{
        docId: string;
        spaceId: string;
    }>): string;
    /**
      * `You do not have permission to perform {{action}} action on doc {{docId}}.`
      */
    ["error.DOC_ACTION_DENIED"](options: Readonly<{
        action: string;
        docId: string;
    }>): string;
    /**
      * `The document update is invalid.`
      */
    ["error.DOC_UPDATE_INVALID"](): string;
    /**
      * `The document update exceeds the size limit.`
      */
    ["error.DOC_UPDATE_TOO_LARGE"](): string;
    /**
      * `Workspace synchronization is temporarily unavailable.`
      */
    ["error.WORKSPACE_SYNC_UNAVAILABLE"](): string;
    /**
      * `Document validation is temporarily unavailable.`
      */
    ["error.DOC_VALIDATION_UNAVAILABLE"](): string;
    /**
      * `Doc {{docId}} under Space {{spaceId}} is blocked from updating.`
      */
    ["error.DOC_UPDATE_BLOCKED"](options: Readonly<{
        docId: string;
        spaceId: string;
    }>): string;
    /**
      * `Your client with version {{version}} is rejected by remote sync server. Please upgrade to {{serverVersion}}.`
      */
    ["error.VERSION_REJECTED"](options: Readonly<{
        version: string;
        serverVersion: string;
    }>): string;
    /**
      * `Invalid doc history timestamp provided.`
      */
    ["error.INVALID_HISTORY_TIMESTAMP"](): string;
    /**
      * `History of {{docId}} at {{timestamp}} under Space {{spaceId}}.`
      */
    ["error.DOC_HISTORY_NOT_FOUND"](options: Readonly<{
        docId: string;
        timestamp: string;
        spaceId: string;
    }>): string;
    /**
      * `Blob {{blobId}} not found in Space {{spaceId}}.`
      */
    ["error.BLOB_NOT_FOUND"](options: Readonly<{
        blobId: string;
        spaceId: string;
    }>): string;
    /**
      * `Blob is invalid.`
      */
    ["error.BLOB_INVALID"](): string;
    /**
      * `Expected to publish a doc, not a Space.`
      */
    ["error.EXPECT_TO_PUBLISH_DOC"](): string;
    /**
      * `Expected to revoke a public doc, not a Space.`
      */
    ["error.EXPECT_TO_REVOKE_PUBLIC_DOC"](): string;
    /**
      * `Expect grant roles on doc {{docId}} under Space {{spaceId}}, not a Space.`
      */
    ["error.EXPECT_TO_GRANT_DOC_USER_ROLES"](options: Readonly<{
        docId: string;
        spaceId: string;
    }>): string;
    /**
      * `Expect revoke roles on doc {{docId}} under Space {{spaceId}}, not a Space.`
      */
    ["error.EXPECT_TO_REVOKE_DOC_USER_ROLES"](options: Readonly<{
        docId: string;
        spaceId: string;
    }>): string;
    /**
      * `Expect update roles on doc {{docId}} under Space {{spaceId}}, not a Space.`
      */
    ["error.EXPECT_TO_UPDATE_DOC_USER_ROLE"](options: Readonly<{
        docId: string;
        spaceId: string;
    }>): string;
    /**
      * `Doc is not public.`
      */
    ["error.DOC_IS_NOT_PUBLIC"](): string;
    /**
      * `Failed to store doc updates.`
      */
    ["error.FAILED_TO_SAVE_UPDATES"](): string;
    /**
      * `Failed to store doc snapshot.`
      */
    ["error.FAILED_TO_UPSERT_SNAPSHOT"](): string;
    /**
      * `A Team workspace is required to perform this action.`
      */
    ["error.ACTION_FORBIDDEN_ON_NON_TEAM_WORKSPACE"](): string;
    /**
      * `Doc default role can not be owner.`
      */
    ["error.DOC_DEFAULT_ROLE_CAN_NOT_BE_OWNER"](): string;
    /**
      * `Can not batch grant doc owner permissions.`
      */
    ["error.CAN_NOT_BATCH_GRANT_DOC_OWNER_PERMISSIONS"](): string;
    /**
      * `Can not set a non-active member as owner.`
      */
    ["error.NEW_OWNER_IS_NOT_ACTIVE_MEMBER"](): string;
    /**
      * `Invalid invitation provided.`
      */
    ["error.INVALID_INVITATION"](): string;
    /**
      * `This invitation belongs to another account.`
      */
    ["error.INVITATION_ACCOUNT_MISMATCH"](): string;
    /**
      * `No more seat available in the Space {{spaceId}}.`
      */
    ["error.NO_MORE_SEAT"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `Unsupported subscription plan: {{plan}}.`
      */
    ["error.UNSUPPORTED_SUBSCRIPTION_PLAN"](options: {
        readonly plan: string;
    }): string;
    /**
      * `Failed to create checkout session.`
      */
    ["error.FAILED_TO_CHECKOUT"](): string;
    /**
      * `A purchase for this plan is still in progress.`
      */
    ["error.PURCHASE_IN_PROGRESS"](): string;
    /**
      * `This plan has a purchase that needs verification. Review your subscriptions before trying again.`
      */
    ["error.PURCHASE_NEEDS_VERIFICATION"](): string;
    /**
      * `Invalid checkout parameters provided.`
      */
    ["error.INVALID_CHECKOUT_PARAMETERS"](): string;
    /**
      * `You have already subscribed to the {{plan}} plan.`
      */
    ["error.SUBSCRIPTION_ALREADY_EXISTS"](options: {
        readonly plan: string;
    }): string;
    /**
      * `Invalid subscription parameters provided.`
      */
    ["error.INVALID_SUBSCRIPTION_PARAMETERS"](): string;
    /**
      * `You didn't subscribe to the {{plan}} plan.`
      */
    ["error.SUBSCRIPTION_NOT_EXISTS"](options: {
        readonly plan: string;
    }): string;
    /**
      * `Your subscription has already been canceled.`
      */
    ["error.SUBSCRIPTION_HAS_BEEN_CANCELED"](): string;
    /**
      * `Your subscription has not been canceled.`
      */
    ["error.SUBSCRIPTION_HAS_NOT_BEEN_CANCELED"](): string;
    /**
      * `Your subscription has expired.`
      */
    ["error.SUBSCRIPTION_EXPIRED"](): string;
    /**
      * `Your subscription has already been in {{recurring}} recurring state.`
      */
    ["error.SAME_SUBSCRIPTION_RECURRING"](options: {
        readonly recurring: string;
    }): string;
    /**
      * `Failed to create customer portal session.`
      */
    ["error.CUSTOMER_PORTAL_CREATE_FAILED"](): string;
    /**
      * `You are trying to access a unknown subscription plan.`
      */
    ["error.SUBSCRIPTION_PLAN_NOT_FOUND"](): string;
    /**
      * `You cannot update an onetime payment subscription.`
      */
    ["error.CANT_UPDATE_ONETIME_PAYMENT_SUBSCRIPTION"](): string;
    /**
      * `A workspace is required to checkout for team subscription.`
      */
    ["error.WORKSPACE_ID_REQUIRED_FOR_TEAM_SUBSCRIPTION"](): string;
    /**
      * `Workspace id is required to update team subscription.`
      */
    ["error.WORKSPACE_ID_REQUIRED_TO_UPDATE_TEAM_SUBSCRIPTION"](): string;
    /**
      * `This subscription is managed by App Store or Google Play. Please manage it in the corresponding store.`
      */
    ["error.MANAGED_BY_APP_STORE_OR_PLAY"](): string;
    /**
      * `Calendar provider request error, status: {{status}}, message: {{message}}`
      */
    ["error.CALENDAR_PROVIDER_REQUEST_ERROR"](options: Readonly<{
        status: string;
        message: string;
    }>): string;
    /**
      * `Copilot session not found.`
      */
    ["error.COPILOT_SESSION_NOT_FOUND"](): string;
    /**
      * `Copilot session input is invalid.`
      */
    ["error.COPILOT_SESSION_INVALID_INPUT"](): string;
    /**
      * `Copilot session has been deleted.`
      */
    ["error.COPILOT_SESSION_DELETED"](): string;
    /**
      * `No copilot provider available: {{modelId}}`
      */
    ["error.NO_COPILOT_PROVIDER_AVAILABLE"](options: {
        readonly modelId: string;
    }): string;
    /**
      * `Failed to generate text.`
      */
    ["error.COPILOT_FAILED_TO_GENERATE_TEXT"](): string;
    /**
      * `Failed to generate embedding with {{provider}}: {{message}}`
      */
    ["error.COPILOT_FAILED_TO_GENERATE_EMBEDDING"](options: Readonly<{
        provider: string;
        message: string;
    }>): string;
    /**
      * `Failed to create chat message.`
      */
    ["error.COPILOT_FAILED_TO_CREATE_MESSAGE"](): string;
    /**
      * `Unsplash is not configured.`
      */
    ["error.UNSPLASH_IS_NOT_CONFIGURED"](): string;
    /**
      * `Action has been taken, no more messages allowed.`
      */
    ["error.COPILOT_ACTION_TAKEN"](): string;
    /**
      * `Doc {{docId}} not found.`
      */
    ["error.COPILOT_DOC_NOT_FOUND"](options: {
        readonly docId: string;
    }): string;
    /**
      * `Some docs not found.`
      */
    ["error.COPILOT_DOCS_NOT_FOUND"](): string;
    /**
      * `Copilot message {{messageId}} not found.`
      */
    ["error.COPILOT_MESSAGE_NOT_FOUND"](options: {
        readonly messageId: string;
    }): string;
    /**
      * `Copilot prompt {{name}} not found.`
      */
    ["error.COPILOT_PROMPT_NOT_FOUND"](options: {
        readonly name: string;
    }): string;
    /**
      * `Copilot prompt is invalid.`
      */
    ["error.COPILOT_PROMPT_INVALID"](): string;
    /**
      * `Copilot provider {{provider}} does not support output type {{kind}}`
      */
    ["error.COPILOT_PROVIDER_NOT_SUPPORTED"](options: Readonly<{
        provider: string;
        kind: string;
    }>): string;
    /**
      * `Provider {{provider}} failed with {{kind}} error: {{message}}`
      */
    ["error.COPILOT_PROVIDER_SIDE_ERROR"](options: Readonly<{
        provider: string;
        kind: string;
        message: string;
    }>): string;
    /**
      * `Embedding feature is disabled, please contact the administrator to enable it in the workspace settings.`
      */
    ["error.COPILOT_EMBEDDING_DISABLED"](): string;
    /**
      * `Embedding feature not available, you may need to install pgvector extension to your database`
      */
    ["error.COPILOT_EMBEDDING_UNAVAILABLE"](): string;
    /**
      * `Selected sources are still processing. Try again shortly.`
      */
    ["error.COPILOT_SELECTED_SOURCES_PROCESSING"](): string;
    /**
      * `Selected sources could not be processed. Remove the failed source or try again.`
      */
    ["error.COPILOT_SELECTED_SOURCES_FAILED"](): string;
    /**
      * `Selected sources are not available for AI retrieval.`
      */
    ["error.COPILOT_SELECTED_SOURCES_UNAVAILABLE"](): string;
    /**
      * `Too many or too much content was selected. Select fewer sources and try again.`
      */
    ["error.COPILOT_SELECTED_SOURCES_LIMIT_EXCEEDED"](): string;
    /**
      * `Failed to add workspace artifact: {{message}}`
      */
    ["error.COPILOT_FAILED_TO_ADD_WORKSPACE_ARTIFACT"](options: {
        readonly message: string;
    }): string;
    /**
      * `Transcription job already exists`
      */
    ["error.COPILOT_TRANSCRIPTION_JOB_EXISTS"](): string;
    /**
      * `Transcription job not found.`
      */
    ["error.COPILOT_TRANSCRIPTION_JOB_NOT_FOUND"](): string;
    /**
      * `Audio not provided.`
      */
    ["error.COPILOT_TRANSCRIPTION_AUDIO_NOT_PROVIDED"](): string;
    /**
      * `You have exceeded your blob size quota.`
      */
    ["error.BLOB_QUOTA_EXCEEDED"](): string;
    /**
      * `You have exceeded your storage quota.`
      */
    ["error.STORAGE_QUOTA_EXCEEDED"](): string;
    /**
      * `You have exceeded your workspace member quota.`
      */
    ["error.MEMBER_QUOTA_EXCEEDED"](): string;
    /**
      * `You have reached the limit of actions in this workspace, please upgrade your plan.`
      */
    ["error.COPILOT_QUOTA_EXCEEDED"](): string;
    /**
      * `Runtime config {{key}} not found.`
      */
    ["error.RUNTIME_CONFIG_NOT_FOUND"](options: {
        readonly key: string;
    }): string;
    /**
      * `Invalid runtime config type  for '{{key}}', want '{{want}}', but get {{get}}.`
      */
    ["error.INVALID_RUNTIME_CONFIG_TYPE"](options: Readonly<{
        key: string;
        want: string;
        get: string;
    }>): string;
    /**
      * `Mailer service is not configured.`
      */
    ["error.MAILER_SERVICE_IS_NOT_CONFIGURED"](): string;
    /**
      * `Cannot delete all admin accounts.`
      */
    ["error.CANNOT_DELETE_ALL_ADMIN_ACCOUNT"](): string;
    /**
      * `Cannot delete own account.`
      */
    ["error.CANNOT_DELETE_OWN_ACCOUNT"](): string;
    /**
      * `Cannot delete account. You are the owner of one or more team workspaces. Please transfer ownership or delete them first.`
      */
    ["error.CANNOT_DELETE_ACCOUNT_WITH_OWNED_TEAM_WORKSPACE"](): string;
    /**
      * `Captcha verification failed.`
      */
    ["error.CAPTCHA_VERIFICATION_FAILED"](): string;
    /**
      * `Invalid session id to generate license key.`
      */
    ["error.INVALID_LICENSE_SESSION_ID"](): string;
    /**
      * `License key has been revealed. Please check your mail box of the one provided during checkout.`
      */
    ["error.LICENSE_REVEALED"](): string;
    /**
      * `Workspace already has a license applied.`
      */
    ["error.WORKSPACE_LICENSE_ALREADY_EXISTS"](): string;
    /**
      * `License not found.`
      */
    ["error.LICENSE_NOT_FOUND"](): string;
    /**
      * `Invalid license to activate. {{reason}}`
      */
    ["error.INVALID_LICENSE_TO_ACTIVATE"](options: {
        readonly reason: string;
    }): string;
    /**
      * `Invalid license update params. {{reason}}`
      */
    ["error.INVALID_LICENSE_UPDATE_PARAMS"](options: {
        readonly reason: string;
    }): string;
    /**
      * `License has expired.`
      */
    ["error.LICENSE_EXPIRED"](): string;
    /**
      * `Unsupported client with version [{{clientVersion}}], required version is [{{requiredVersion}}].`
      */
    ["error.UNSUPPORTED_CLIENT_VERSION"](options: Readonly<{
        clientVersion: string;
        requiredVersion: string;
    }>): string;
    /**
      * `This Atlas Wiki server is too old for this client. Please upgrade the server to {{requiredVersion}}.`
      */
    ["error.UNSUPPORTED_SERVER_VERSION"](options: {
        readonly requiredVersion: string;
    }): string;
    /**
      * `Notification not found.`
      */
    ["error.NOTIFICATION_NOT_FOUND"](): string;
    /**
      * `Mentioned user can not access doc {{docId}}.`
      */
    ["error.MENTION_USER_DOC_ACCESS_DENIED"](options: {
        readonly docId: string;
    }): string;
    /**
      * `You can not mention yourself.`
      */
    ["error.MENTION_USER_ONESELF_DENIED"](): string;
    /**
      * `Invalid app config for module `{{module}}` with key `{{key}}`. {{hint}}.`
      */
    ["error.INVALID_APP_CONFIG"](options: Readonly<{
        module: string;
        key: string;
        hint: string;
    }>): string;
    /**
      * `Invalid app config input: {{message}}`
      */
    ["error.INVALID_APP_CONFIG_INPUT"](options: {
        readonly message: string;
    }): string;
    /**
      * `Search index for Space {{spaceId}} is not ready yet.`
      */
    ["error.SEARCH_INDEX_NOT_READY"](options: {
        readonly spaceId: string;
    }): string;
    /**
      * `Search permissions are still syncing. Please try again shortly.`
      */
    ["error.SEARCH_PERMISSION_SYNCING"](): string;
    /**
      * `Search provider is temporarily unavailable.`
      */
    ["error.SEARCH_PROVIDER_UNAVAILABLE"](): string;
    /**
      * `Search index is temporarily unavailable.`
      */
    ["error.SEARCH_INDEX_FAILED"](): string;
    /**
      * `Search provider not found.`
      */
    ["error.SEARCH_PROVIDER_NOT_FOUND"](): string;
    /**
      * `Invalid request argument to search provider: {{reason}}`
      */
    ["error.INVALID_SEARCH_PROVIDER_REQUEST"](options: {
        readonly reason: string;
    }): string;
    /**
      * `Invalid indexer input: {{reason}}`
      */
    ["error.INVALID_INDEXER_INPUT"](options: {
        readonly reason: string;
    }): string;
    /**
      * `Comment not found.`
      */
    ["error.COMMENT_NOT_FOUND"](): string;
    /**
      * `Reply not found.`
      */
    ["error.REPLY_NOT_FOUND"](): string;
    /**
      * `Comment attachment not found.`
      */
    ["error.COMMENT_ATTACHMENT_NOT_FOUND"](): string;
    /**
      * `You have exceeded the comment attachment size quota.`
      */
    ["error.COMMENT_ATTACHMENT_QUOTA_EXCEEDED"](): string;
} { const { t } = useTranslation(); return useMemo(() => createProxy((key) => t.bind(null, key)), [t]); }
function createComponent(i18nKey: string) {
    return (props) => createElement(Trans, { i18nKey, shouldUnescape: true, ...props });
}
export const TypedTrans: {
    /**
      * `Opening <1>Atlas Wiki</1> app now`
      */
    ["com.affine.auth.open.affine.prompt"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `This doc is now opened in <1>Atlas Wiki</1> app`
      */
    ["com.affine.auth.open.affine.open-doc-prompt"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `To continue signing in, please enter the code that was sent to <a>{{email}}</a>.`
      */
    ["com.affine.auth.sign.auth.code.hint"]: ComponentType<TypedTransProps<{
        readonly email: string;
    }, {
        a: JSX.Element;
    }>>;
    /**
      * `Or <1>sign in with password</1> instead.`
      */
    ["com.affine.auth.sign.auth.code.message.password"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `This is an Atlas Wiki server hosted by you or your team. After signing in, workspace data is saved to the Atlas Wiki server you enter, not to Atlas Wiki Cloud. <1>Learn more about self-hosting.</1>`
      */
    ["com.affine.auth.sign.add-selfhosted.description"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `By clicking “Continue with Google/Email” above, you acknowledge that you agree to Atlas Wiki's <1>Terms of Conditions</1> and <3>Privacy Policy</3>.`
      */
    ["com.affine.auth.sign.message"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
        ["3"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> selected`
    
      * - com.affine.collection.toolbar.selected_one: `<0>{{count}}</0> collection selected`
    
      * - com.affine.collection.toolbar.selected_other: `<0>{{count}}</0> collection(s) selected`
      */
    ["com.affine.collection.toolbar.selected"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> collection selected`
      */
    ["com.affine.collection.toolbar.selected_one"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> collection(s) selected`
      */
    ["com.affine.collection.toolbar.selected_other"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `Deleting <1>{{tag}}</1> cannot be undone, please proceed with caution.`
      */
    ["com.affine.delete-tags.confirm.description"]: ComponentType<TypedTransProps<{
        readonly tag: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `Selected <1>{{selectedCount}}</1>, filtered <3>{{filteredCount}}</3>`
      */
    ["com.affine.editCollection.rules.countTips"]: ComponentType<TypedTransProps<Readonly<{
        selectedCount: string;
        filteredCount: string;
    }>, {
        ["1"]: JSX.Element;
        ["3"]: JSX.Element;
    }>>;
    /**
      * `Please <1>add rules</1> to save this collection or switch to <3>Docs</3>, use manual selection mode`
      */
    ["com.affine.editCollection.rules.empty.noRules.tips"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
        ["3"]: JSX.Element;
    }>>;
    /**
      * `Docs that meet the rules will be added to the current collection <2>{{highlight}}</2>`
      */
    ["com.affine.editCollection.rules.tips"]: ComponentType<TypedTransProps<{
        readonly highlight: string;
    }, {
        ["2"]: JSX.Element;
    }>>;
    /**
      * `If you are still experiencing this issue, please <1>contact us through the community</1>.`
      */
    ["com.affine.error.contact-us"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> selected`
    
      * - com.affine.page.toolbar.selected_one: `<0>{{count}}</0> doc selected`
    
      * - com.affine.page.toolbar.selected_other: `<0>{{count}}</0> doc(s) selected`
      */
    ["com.affine.page.toolbar.selected"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> doc selected`
      */
    ["com.affine.page.toolbar.selected_one"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> doc(s) selected`
      */
    ["com.affine.page.toolbar.selected_other"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `This action deletes the old Favourites section. <b>Your documents are safe</b>, ensure you've moved your frequently accessed documents to the new personal Favourites section.`
      */
    ["com.affine.rootAppSidebar.migration-data.clean-all.description"]: ComponentType<TypedTransProps<Readonly<{}>, {
        b: JSX.Element;
    }>>;
    /**
      * `<b>Your documents are safe</b>, but you'll need to re-pin your most-used ones. "Favourites" are now personal. Move items from the old shared section to your new personal section or remove the old one by clicking "Empty the old favourites" now.`
      */
    ["com.affine.rootAppSidebar.migration-data.help.description"]: ComponentType<TypedTransProps<Readonly<{}>, {
        b: JSX.Element;
    }>>;
    /**
      * `No doc titles contain <1>{{search}}</1>`
      */
    ["com.affine.selectPage.empty.tips"]: ComponentType<TypedTransProps<{
        readonly search: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `Are you sure you want to delete your account from <1>{{server}}</1>?`
      */
    ["com.affine.setting.account.delete.confirm-delete-description-1"]: ComponentType<TypedTransProps<{
        readonly server: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `Your account will be inaccessible, and your personal space on the server will be permanently deleted. You can remove local data by uninstalling the app or clearing your browser storage. <1>This action is irreversible.</1>`
      */
    ["com.affine.setting.account.delete.confirm-delete-description-2"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `Type <1>{{email}}</1> to confirm account deletion.`
      */
    ["com.affine.setting.account.delete.email-confirm-description"]: ComponentType<TypedTransProps<{
        readonly email: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `Settings changed; please restart the app. <1>Restart</1>`
      */
    ["com.affine.settings.editorSettings.general.spell-check.restart-hint"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `Meeting Features Available <strong>Free</strong> in Beta Phase`
      */
    ["com.affine.settings.meetings.setting.prompt.2"]: ComponentType<TypedTransProps<Readonly<{}>, {
        strong: JSX.Element;
    }>>;
    /**
      * `<strong>Where AI meets your meetings - affine your collaboration.</strong>
    <ul><li>Extract Action Items & Key Insights Instantly</li><li>Smart Auto-Capture Starts With Your Meeting</li><li>Seamless Integration Across All Meeting Platforms</li><li>One Unified Space for All Your Meeting's Context</li><li>Your AI Assistant with Every Meeting Context Preserved</li></ul>`
      */
    ["com.affine.settings.meetings.setting.welcome.hints"]: ComponentType<TypedTransProps<Readonly<{}>, {
        strong: JSX.Element;
        ul: JSX.Element;
        li: JSX.Element;
    }>>;
    /**
      * `Utilize the meeting notes and AI summarization features provided by Atlas Wiki. <1>Discuss more in the community</1>.`
      */
    ["com.affine.settings.meetings.enable.description"]: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `The "<1>{{ name }}</1>" property will be removed. This action cannot be undone.`
      */
    ["com.affine.settings.workspace.properties.delete-property-desc"]: ComponentType<TypedTransProps<{
        readonly name: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `Manage workspace <1>{{name}}</1> properties`
      */
    ["com.affine.settings.workspace.properties.header.subtitle"]: ComponentType<TypedTransProps<{
        readonly name: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> selected`
    
      * - com.affine.tag.toolbar.selected_one: `<0>{{count}}</0> tag selected`
    
      * - com.affine.tag.toolbar.selected_other: `<0>{{count}}</0> tag(s) selected`
      */
    ["com.affine.tag.toolbar.selected"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> tag selected`
      */
    ["com.affine.tag.toolbar.selected_one"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `<0>{{count}}</0> tag(s) selected`
      */
    ["com.affine.tag.toolbar.selected_other"]: ComponentType<TypedTransProps<{
        readonly count: string | number | bigint;
    }, {
        ["0"]: JSX.Element;
    }>>;
    /**
      * `Deleting <1>{{workspace}}</1> cannot be undone, please proceed with caution. All contents will be lost.`
      */
    ["com.affine.workspaceDelete.description"]: ComponentType<TypedTransProps<{
        readonly workspace: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `Deleting <1>{{workspace}}</1> will delete both local data and synced server data. This cannot be undone, so please proceed with caution.`
      */
    ["com.affine.workspaceDelete.description2"]: ComponentType<TypedTransProps<{
        readonly workspace: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * ` We recommend the <1>Chrome</1> browser for optimal experience.`
      */
    recommendBrowser: ComponentType<TypedTransProps<Readonly<{}>, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `<1>{{username}}</1> mentioned you in <2>{{docTitle}}</2>`
      */
    ["com.affine.notification.mention"]: ComponentType<TypedTransProps<Readonly<{
        username: string;
        docTitle: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
    }>>;
    /**
      * `<1>{{username}}</1> commented in <2>{{docTitle}}</2>`
      */
    ["com.affine.notification.comment"]: ComponentType<TypedTransProps<Readonly<{
        username: string;
        docTitle: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
    }>>;
    /**
      * `<1>{{username}}</1> mentioned you in a comment in <2>{{docTitle}}</2>`
      */
    ["com.affine.notification.comment-mention"]: ComponentType<TypedTransProps<Readonly<{
        username: string;
        docTitle: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
    }>>;
    /**
      * `<1>{{username}}</1> has accepted your invitation`
      */
    ["com.affine.notification.invitation-accepted"]: ComponentType<TypedTransProps<{
        readonly username: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `<1>{{username}}</1> has requested to join <2>{{workspaceName}}</2>`
      */
    ["com.affine.notification.invitation-review-request"]: ComponentType<TypedTransProps<Readonly<{
        username: string;
        workspaceName: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
    }>>;
    /**
      * `<1>{{username}}</1> has declined your request to join <2>{{workspaceName}}</2>`
      */
    ["com.affine.notification.invitation-review-declined"]: ComponentType<TypedTransProps<Readonly<{
        username: string;
        workspaceName: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
    }>>;
    /**
      * `<1>{{username}}</1> has approved your request to join <2>{{workspaceName}}</2>`
      */
    ["com.affine.notification.invitation-review-approved"]: ComponentType<TypedTransProps<Readonly<{
        username: string;
        workspaceName: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
    }>>;
    /**
      * `There is an issue regarding your invitation to <1>{{workspaceName}}</1> `
      */
    ["com.affine.notification.invitation-blocked"]: ComponentType<TypedTransProps<{
        readonly workspaceName: string;
    }, {
        ["1"]: JSX.Element;
    }>>;
    /**
      * `<1>{{username}}</1> invited you to join <2>{{workspaceName}}</2>`
      */
    ["com.affine.notification.invitation"]: ComponentType<TypedTransProps<Readonly<{
        username: string;
        workspaceName: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
    }>>;
    /**
      * `Unable to join <1/> <2>{{workspaceName}}</2> due to insufficient seats available.`
      */
    ["com.affine.fail-to-join-workspace.description-1"]: ComponentType<TypedTransProps<{
        readonly workspaceName: string;
    }, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
    }>>;
    /**
      * `You requested to join <1/> <2>{{workspaceName}}</2> with <3>{{userEmail}}</3>, the workspace owner and team admins will review your request.`
      */
    ["com.affine.sent-request-to-join-workspace.description"]: ComponentType<TypedTransProps<Readonly<{
        workspaceName: string;
        userEmail: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
        ["3"]: JSX.Element;
    }>>;
    /**
      * `Unable to process your request to join <1/> <2>{{workspaceName}}</2> with <3>{{userEmail}}</3>, the workspace has reached its member limit. Please contact the workspace owner for available seats.`
      */
    ["com.affine.failed-to-send-request.description"]: ComponentType<TypedTransProps<Readonly<{
        workspaceName: string;
        userEmail: string;
    }>, {
        ["1"]: JSX.Element;
        ["2"]: JSX.Element;
        ["3"]: JSX.Element;
    }>>;
} = /*#__PURE__*/ createProxy(createComponent);
