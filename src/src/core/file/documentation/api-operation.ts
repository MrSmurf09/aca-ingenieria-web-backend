export const API_OPERATION = {
  UPLOAD: {
    summary: 'Upload a file',
    description:
      'Stores one file sent as multipart in the "file" field. The type is detected from the content, not from the name or the declared type; the owner is the authenticated account.',
  },
  GET_FILE: {
    summary: 'Get the metadata of a file',
    description:
      'Returns the metadata of a file and where to fetch its content. Only the owner or an account with FILES_ADMINISTRATION.MANAGE can read it.',
  },
  CONTENT: {
    summary: 'Download the content of a file',
    description:
      'Streams the bytes of a file with its stored type, as an attachment. Only the owner or an account with FILES_ADMINISTRATION.MANAGE can read it.',
  },
  REMOVE: {
    summary: 'Delete a file',
    description:
      'Soft-deletes a file: it stops being readable at once and its object is removed later by the nightly cleanup. Files that another feature manages (the profile photo) are refused with 409: they are removed through that feature.',
  },
};
