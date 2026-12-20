// Columns the users list may be sorted by (ListUsersQueryDto.sortBy). An allowlist, never a free column name,
// so a client cannot order by `password`.
export const USER_LIST_SORT_FIELDS = ['name', 'email', 'createdAt'] as const;

export type UserListSortField = (typeof USER_LIST_SORT_FIELDS)[number];

export const USER_LIST_SEARCH_MAX_LENGTH = 100;
