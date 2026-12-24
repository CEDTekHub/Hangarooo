/** The owner's switches. Only CedTEKHub should change these. */
export const SITE = {
  /* true: visitors may install Hangaroo as an app. false: no install button, no app details, and an installed copy will not open the game. */
  allowInstall: false,
  /* Where the game may run. A copy on any other address shows a permission notice. Leave the list empty to allow every address.
     'localhost' also covers private classroom addresses such as 192.168.1.5, for testing on your own computer. */
  homes: ['cedtekhub.github.io', 'localhost', '127.0.0.1', 'claudeusercontent.com'],
  /* Shown on the permission notice, for example 'https://example.com/contact'. Also linked on the Copyright page. Empty: CedTEKHub is named without a link. */
  contact: 'https://cedventuresineduspark.blogspot.com/'
};
