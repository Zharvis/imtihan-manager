/** Rejects a value of only spaces, which `required` alone accepts. */
export const notBlank = { required: true, pattern: ".*\\S.*", maxLength: 200 };
