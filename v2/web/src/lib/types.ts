export type DriveFolder = {
  id: number | null;
  name: string;
  parent_id?: number | null;
};

export type DriveFile = {
  id: number;
  folder_id?: number | null;
  name: string;
  size: number;
  mime_type?: string;
  file_ext?: string;
  created_at: string;
  icon_type: string;
};
