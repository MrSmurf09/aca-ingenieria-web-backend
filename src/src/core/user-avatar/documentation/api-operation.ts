export const API_OPERATION = {
  SET_MY_AVATAR: {
    summary: 'Set my profile photo',
    description:
      'Stores the photo sent as multipart in the "file" field (png, jpeg, webp or gif, up to 5 MB) and replaces the previous one. The account comes from the token.',
  },
  REMOVE_MY_AVATAR: {
    summary: 'Remove my profile photo',
    description: "Removes the authenticated user's photo. Removing a photo that does not exist is not an error.",
  },
  GET_USER_AVATAR: {
    summary: "Get a user's profile photo",
    description:
      'Streams the photo of a user. Allowed for the user themselves and for accounts with USERS_ADMINISTRATION.VIEW.',
  },
  REMOVE_USER_AVATAR: {
    summary: "Remove a user's profile photo",
    description: 'Moderation: removes the photo of any user. Needs USERS_ADMINISTRATION.EDIT.',
  },
};
