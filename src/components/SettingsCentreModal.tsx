import React from 'react';
import type { Settings, Trip } from '../types.ts';
import { ModalWrapper } from './Modals.tsx';
import { SettingsWorkspace } from './SettingsWorkspace.tsx';

interface SettingsCentreModalProps {
  settings: Settings;
  trips?: Trip[];
  onClose: () => void;
  onSaveSettings: (settings: Settings) => void;
  onUpdateTrip?: (updatedTrip: Trip, log?: { action: string; detail: string }) => void;
  onOpenReorderTabs?: () => void;
  onOpenGithubSync?: () => void;
  onOpenBackupManager?: () => void;
  onOpenMapSettings?: () => void;
  onExportBackup?: () => void;
  onImportBackup?: (file: File) => void;
  onExportZipArchive?: () => void;
  onRestoreZipArchive?: (file: File) => void;
  onOpenTrash?: () => void;
  onOpenActivityLog?: () => void;
  onManageCategories?: () => void;
  githubConfigured?: boolean;
  onGithubPush?: () => void;
  onGithubPull?: () => void;
  onShowToast: (msg: string) => void;
}

export const SettingsCentreModal: React.FC<SettingsCentreModalProps> = ({
  settings,
  trips = [],
  onClose,
  onSaveSettings,
  onUpdateTrip,
  onOpenReorderTabs,
  onOpenGithubSync,
  onOpenBackupManager,
  onOpenMapSettings,
  onExportBackup,
  onImportBackup,
  onExportZipArchive,
  onRestoreZipArchive,
  onOpenTrash,
  onOpenActivityLog,
  onManageCategories,
  githubConfigured,
  onGithubPush,
  onGithubPull,
  onShowToast
}) => {
  return (
    <ModalWrapper
      title="Personalisation & Control Centre"
      onClose={onClose}
      wide={true}
    >
      <SettingsWorkspace
        settings={settings}
        trips={trips}
        onBack={onClose}
        onSaveSettings={next => {
          onSaveSettings(next);
          onClose();
        }}
        onUpdateTrip={onUpdateTrip}
        onOpenReorderTabs={onOpenReorderTabs}
        onOpenGithubSync={onOpenGithubSync}
        onOpenBackupManager={onOpenBackupManager}
        onOpenMapSettings={onOpenMapSettings}
        onExportBackup={onExportBackup}
        onImportBackup={onImportBackup}
        onExportZipArchive={onExportZipArchive}
        onRestoreZipArchive={onRestoreZipArchive}
        onOpenTrash={onOpenTrash}
        onOpenActivityLog={onOpenActivityLog}
        onManageCategories={onManageCategories}
        githubConfigured={githubConfigured}
        onGithubPush={onGithubPush}
        onGithubPull={onGithubPull}
        onShowToast={onShowToast}
        variant="modal"
      />
    </ModalWrapper>
  );
};
