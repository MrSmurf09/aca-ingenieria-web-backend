export interface UserSeedItem {
  name: string;
  nickName: string;
  email: string;
  password: string;
  // Catalog Role key (see seeds/catalog/catalog.data.ts) to assign this user — must exist there.
  roleKey: string;
}
