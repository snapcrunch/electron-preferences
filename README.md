# Electron Preferences

> An Electron store with built-in preferences management

<img src="misc/demo.png" />

- [Electron Preferences](#electron-preferences)
  - [Introduction](#introduction)
  - [Features](#features)
    - [Field Types](#field-types)
  - [Demo](#demo)
  - [Getting Started](#getting-started)
  - [From the Main process](#from-the-main-process)
  - [From the Renderer process](#from-the-renderer-process)
  - [Customization](#customization)
  - [Icons](#icons)
  - [Example Code](#example-preferences-code)

## Introduction

This package provides [Electron](https://electronjs.org/) developers with a simple, consistent interface for managing user preferences. It includes two primary components:

- A simple key/value store API for interacting with the service.
- A GUI interface allowing users to manage preference values in the frontend of your application.

## Features

- A drop-in Electron key/value store
- Built-in preference manager
- Icons for preference groups
- Default values
- Hidden values
- Color Picker and Accelerator input for keyboard shortcuts
- Easily read / write values via the built-in API
- Components are written in React, adding new inputs is straightforward
- Persists preferences atomically as formatted JSON using Node's native `fs` module
- Customize styles using CSS
- Customize the layout of the preference manager using JSON
- Ability to conditionally show/hide different preferences

#### Field Types

The library includes built-in support for the following field types:

| Preference `type` | Description                                                                  |
| ----------------- |------------------------------------------------------------------------------|
| `text`            | `<input type="text"/>`                                                       |
| `number`          | `<input type="number"/>`                                                     |
| `dropdown`        | `<select>`                                                                   |
| `radio`           | `<input type="radio"/>`                                                      |
| `checkbox`        | `<input type="checkbox"/>`                                                   |
| `slider`          | `<input type="range"/>`                                                      |
| `file`            | `<input type="file"/>`                                                       |
| `accelerator`     | Keyboard shortcut input                                                      |
| `color`           | Color picker input supporting `hex`, `rgb`, and `hsl` formats                |
| `list`            | Ordered list with create/read/update/delete functionality                    |
| `button`          | An IPC button to pass simple click events back to the main process           |
| `message`         | Read-only HTML panel for displaying information                              |
| `secret`          | Secret field. Value is stored encrypted. Decrypt via `preferences.decrypt()` |

---

<img src="misc/demo.gif" />

## Demo

To see the library in action, clone this repository and see the demo application that is included within the `example` folder:

```sh
$ git clone https://github.com/tkambler/electron-preferences.git
$ cd electron-preferences && npm install
$ npm run build
$ npm run example
```

##### Other helpful scripts

```sh
$ npm run lint
```

## Getting Started

To quickly add `electron-preferences` to your existing Electron app:

```sh
# From your Electron project root...
$ npm install electron-preferences
```

Then import and initialize the preference store.

### From the Main process

Within your application's main process, create a new instance of the `ElectronPreferences` class, as shown below.

For an example usage of the library, check out `example/preferences.js`

```js
const ElectronPreferences = require('electron-preferences');
// import ElectronPreferences from 'electron-preferences'; // ...or if you prefer to use module imports

//Import electron `app` module and nodes `path` module
const { app } = require('electron');
const path = require('path');

const preferences = new ElectronPreferences({
	config: {
		debounce: 150, // debounce preference save settings event; 0 to disable
	},


	// Override default preference BrowserWindow values (security-critical webPreferences such as contextIsolation, nodeIntegration, sandbox, and preload are always enforced)
    browserWindowOverrides: { /* ... */ },
	
	// Create an optional menu bar
	menu: Menu.buildFromTemplate(/* ... */),
	
	// Provide a custom CSS file, relative to your appPath.
	css: 'preference-styles.css',

	// Preference file path. Where your preferences are saved (required)
	dataStore: path.join(app.getPath("userData"), 'preferences.json'),

	// Preference default values
	defaults: { 
		about: {
			name: 'Albert'
		}
	 },

	// Preference sections visible to the UI
	sections: [
		{
			id: 'about',
			label: 'About You',
			icon: 'single-01', // See the list of available icons below
			form: {
				groups: [
					{
						label: 'About You', // optional
						fields: [
							{
								label: 'Name',
								key: 'name',
								type: 'text',
								help: 'What is your name?'
							},
							// ...
						]
					},
					// ...
				]
			}
		},
		// ...
	]
})

// Show the preferences window on demand.
preferences.show();
//or show a specific section by its ID
preferences.show("about");

// Get a value from the preferences data store
const name = preferences.value('about.name');

// Save a value within the preferences data store
preferences.value('about.name', 'Einstein');

// Subscribing to preference changes.
preferences.on('save', (preferences) => {
  console.log(`Preferences were saved.`, JSON.stringify(preferences, null, 4));
});

// Using a button field with `channel: 'reset'`
preferences.on('click', (key) => {
  if (key === 'resetButton') {
    resetApp();
  }
});
```

### From the Renderer process

```js
const { ipcRenderer, remote } = require('electron');

// Fetch the preferences object
const preferences = ipcRenderer.sendSync('getPreferences');

// Display the preferences window
ipcRenderer.send('showPreferences');
// Or show a specific section:
ipcRenderer.send('showPreferences', 'about');

// Listen to the `preferencesUpdated` event to be notified when preferences are changed.
ipcRenderer.on('preferencesUpdated', (e, preferences) => {
	console.log('Preferences were updated', preferences);
});

// Instruct the preferences service to update the preferences object from within the renderer.
ipcRenderer.sendSync('setPreferences', { ... });

// Reset preferences back to their default values.
ipcRenderer.send('resetToDefaults');
```

> **Note:** The legacy `'restoreDefaults'` IPC channel is deprecated and delegates to `'resetToDefaults'`; use `'resetToDefaults'` instead.


## Field Properties API
All properties are string value types unless indicated.

##### `key` _(required)_
Identifier for the preference to change. Preferences are referenced using a concatenation of `<section_id>.<field_key>`

##### `label` _(optional)_
Title label for the preference.

##### `help` _(optional)_
Help text to be displayed below the preference.

##### `hideFunction` _(optional)_
A function which provides the current preferences object and returns a boolean whether or not the current field should be hidden in the preferences window.


### Field-specific properties
> _field_ `{ type: "..." }`

### `accelerator`

##### `allowOnlyModifier`
`boolean`
Allow modifier-only shortcuts to be set, like `Alt`

##### `modifierRequired`
`boolean`
Require a modifier (ctrl, alt, shift, meta) to be used in the accelerator shortcut.

### `button`
Clicking the button sends an IPC event that emits a `'click'` event on the `ElectronPreferences` instance with the field's `key` (e.g. `preferences.on('click', (key) => { ... })`).

##### `buttonLabel`
`string`
Text displayed inside the button. Default `'Click Here'`.

##### `hideLabel`
`boolean`
Hide the field label displayed above the button when set to `true`. Default `false`.

### `checkbox`

### `color`
##### `format`
`'hex' | 'rgb' | 'hsl'`
Controls the stored preference format and whether alpha selection is enabled:
- `'hex'`: stores a hex string (e.g. `'#ff0000'`), alpha disabled.
- `'rgb'`: stores `{ r, g, b, a }` (`r`, `g`, `b` in `0–255`, `a` in `0–1`), alpha enabled.
- `'hsl'`: stores `{ h, s, l, a }` (`h` in `0–360`, `s`, `l`, `a` in `0–1`), alpha enabled.
- If omitted, stores `{ hex, rgb, hsl, hsv, oldHue }` with alpha enabled.

### `dropdown`

### `file`

### `list`
##### `modalCloseTimeoutMS`
`number`
number in ms. Timeout before the modal dialog is closed. Default 100ms.

### `message`
Displays a read-only heading and HTML `content` panel. HTML in `content` is sanitized with [DOMPurify](https://github.com/cure53/DOMPurify) before rendering to strip scripts, embedded `<style>`/`<form>` tags, event handlers, and unsafe URLs while preserving standard markup. The preferences window blocks in-window navigation and popup windows (`http:` and `https:` links open in the user's system browser via `shell.openExternal`, and non-HTTP(S) links are blocked) and enforces a Content-Security-Policy allowing local scripts, local/inline styles, local/`data:`/`https:` images, and local/`data:` fonts.

### `number`

### `radio`

### `slider`

### `text`

### `secret`
All data stored as secret will be encrypted via electron's [safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage). The output buffer is saved as base64 string.
To decrypt this string, use the `preferences.decrypt(encryptedSecretString)` function.
⚠️ Please notice that on some OS systems, [safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage) will only be available after electron's `ready` event has triggered! (https://www.electronjs.org/docs/latest/api/safe-storage#safestorageisencryptionavailable)
##### `modalCloseTimeoutMS`
`number`
number in ms. Timeout before the modal dialog is closed. Default 100ms.


## Customization

### Conditional preferences
Sections, groups or fields can be conditionally hidden.
Each one of these entities support the `hideFunction` property. This function has the current preferences as parameter and requires a boolean whether or not this entity should be hidden. `hideFunction` callbacks are evaluated in the main process (without serializing or `eval`ing code in the renderer), so closures over main-process state work as expected.

#### Example
````javascript
hideFunction: (preferences) => {
  // hide when sectionsEnabler.group2 preference is false  
  return !preferences.sectionsEnabler?.group2;
}
````

⚠️ Conditional preferences may be available in the preferences, even if they are hidden. It's up to the end user to first check on the hidden expression in case the conditional preference is hidden/shown or enabled/disabled.

### Dark or Light? 🌓

You prefer a dark theme over a light theme? No problem, we have them both. The library will use whatever theme you're using with Electron. See the example on how to add the option to your preferences.

<img src="misc/dark.png" />
<img src="misc/light.png" />

Still not matching your layout? You can easily customize the complete look by injecting your own custom CSS! Set `config.css` to a CSS file path relative to `app.getAppPath()` (paths resolving outside the application directory are rejected); it is loaded in the main process and applied via Electron's `webContents.insertCSS`. Note that relative `url(...)` references inside custom CSS resolve relative to `build/index.html` rather than the CSS file's directory, and stylesheet/asset loads are governed by the preferences window Content-Security-Policy (`style-src 'self' 'unsafe-inline'`, `img-src 'self' data: https:`, `font-src 'self' data:`).

### Icons

The following icons come packaged with the library and can be specified when you define the layout of your preferences window.

<table style="width: 100%;">
<thead>
	<tr>
		<th>Name</th>
		<th>Icon</th>
	</tr>
</thead>
<tbody>
	<tr>
		<td>`archive-2`</td>
		<td><img src="assets/svg/archive-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`archive-paper`</td>
		<td><img src="assets/svg/archive-paper.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`award-48`</td>
		<td><img src="assets/svg/award-48.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`badge-13`</td>
		<td><img src="assets/svg/badge-13.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`bag-09`</td>
		<td><img src="assets/svg/bag-09.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`barcode-qr`</td>
		<td><img src="assets/svg/barcode-qr.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`bear-2`</td>
		<td><img src="assets/svg/bear-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`bell-53`</td>
		<td><img src="assets/svg/bell-53.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`bookmark-2`</td>
		<td><img src="assets/svg/bookmark-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`brightness-6`</td>
		<td><img src="assets/svg/brightness-6.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`briefcase-24`</td>
		<td><img src="assets/svg/briefcase-24.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`calendar-60`</td>
		<td><img src="assets/svg/calendar-60.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`camera-20`</td>
		<td><img src="assets/svg/camera-20.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`cart-simple`</td>
		<td><img src="assets/svg/cart-simple.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`chat-46`</td>
		<td><img src="assets/svg/chat-46.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`check-circle-07`</td>
		<td><img src="assets/svg/check-circle-07.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`cloud-26`</td>
		<td><img src="assets/svg/cloud-26.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`compass-05`</td>
		<td><img src="assets/svg/compass-05.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`dashboard-level`</td>
		<td><img src="assets/svg/dashboard-level.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`diamond`</td>
		<td><img src="assets/svg/diamond.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`edit-78`</td>
		<td><img src="assets/svg/edit-78.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`email-84`</td>
		<td><img src="assets/svg/email-84.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`eye-19`</td>
		<td><img src="assets/svg/eye-19.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`favourite-31`</td>
		<td><img src="assets/svg/favourite-31.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`flag-points-32`</td>
		<td><img src="assets/svg/flag-points-32.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`flash-21`</td>
		<td><img src="assets/svg/flash-21.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`folder-15`</td>
		<td><img src="assets/svg/folder-15.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`gift-2`</td>
		<td><img src="assets/svg/gift-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`grid-45`</td>
		<td><img src="assets/svg/grid-45.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`handout`</td>
		<td><img src="assets/svg/handout.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`heart-2`</td>
		<td><img src="assets/svg/heart-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`home-52`</td>
		<td><img src="assets/svg/home-52.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`image`</td>
		<td><img src="assets/svg/image.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`key-25`</td>
		<td><img src="assets/svg/key-25.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`layers-3`</td>
		<td><img src="assets/svg/layers-3.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`like-2`</td>
		<td><img src="assets/svg/like-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`link-72`</td>
		<td><img src="assets/svg/link-72.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`lock-open`</td>
		<td><img src="assets/svg/lock-open.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`lock`</td>
		<td><img src="assets/svg/lock.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`multiple-11`</td>
		<td><img src="assets/svg/multiple-11.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`notes`</td>
		<td><img src="assets/svg/notes.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`pencil`</td>
		<td><img src="assets/svg/pencil.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`phone-2`</td>
		<td><img src="assets/svg/phone-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`preferences`</td>
		<td><img src="assets/svg/preferences.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`send-2`</td>
		<td><img src="assets/svg/send-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`settings-gear-63`</td>
		<td><img src="assets/svg/settings-gear-63.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`single-01`</td>
		<td><img src="assets/svg/single-01.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`single-folded-content`</td>
		<td><img src="assets/svg/single-folded-content.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`skull-2`</td>
		<td><img src="assets/svg/skull-2.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`spaceship`</td>
		<td><img src="assets/svg/spaceship.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`square-download`</td>
		<td><img src="assets/svg/square-download.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`square-upload`</td>
		<td><img src="assets/svg/square-upload.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`support-16`</td>
		<td><img src="assets/svg/support-16.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`trash-simple`</td>
		<td><img src="assets/svg/trash-simple.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`turtle`</td>
		<td><img src="assets/svg/turtle.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`vector`</td>
		<td><img src="assets/svg/vector.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`video-66`</td>
		<td><img src="assets/svg/video-66.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`wallet-43`</td>
		<td><img src="assets/svg/wallet-43.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`widget`</td>
		<td><img src="assets/svg/widget.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`world`</td>
		<td><img src="assets/svg/world.svg" height="40" width="40" /></td>
	</tr>
	<tr>
		<td>`zoom-2`</td>
		<td><img src="assets/svg/zoom-2.svg" height="40" width="40" /></td>
	</tr>
</tbody>
</table>

## Example preferences code

```js
const electron = require('electron');
const app = electron.app;
const path = require('path');
const os = require('os');
const ElectronPreferences = require('electron-preferences');
// import ElectronPreferences from 'electron-preferences' //Or if you prefer to use module imports

const preferences = new ElectronPreferences({
  config: {
    /**
     * Where should preferences be saved?
    */
    dataStore: path.resolve(app.getPath('userData'), 'preferences.json'),
    css: 'preferences.css', // Custom CSS File
    debounce: 200, // debounce saving preferences, 0 to disable
  },
  /**
   * Default values.
   */
  defaults: {
    notes: {
      folder: path.resolve(os.homedir(), 'Notes'),
    },
    markdown: {
      auto_format_links: true,
      show_gutter: false,
    },
    preview: {
      show: true,
    },
    drawer: {
      show: true,
    },
  },
  /**
   * The preferences window is divided into sections. Each section has a label, an icon, and one or
   * more fields associated with it. Each section should also be given a unique ID.
   */
  sections: [
    {
      id: 'about',
      label: 'About You',
      /**
       * See the list of available icons below.
       */
      icon: 'single-01',
      form: {
        groups: [
          {
            /**
             * Group heading is optional.
             */
            label: 'About You',
            fields: [
              {
                label: 'First Name',
                key: 'first_name',
                type: 'text',
                /**
                 * Optional text to be displayed beneath the field.
                 */
                help: 'What is your first name?',
              },
              {
                label: 'Last Name',
                key: 'last_name',
                type: 'text',
                help: 'What is your last name?',
              },
              {
                label: 'Password',
                key: 'password',
                type: 'secret'
              },
              {
                label: 'Enable Gender',
                key: 'enableGender',
                type: "radio",
                options: [
                  {label: "No", value: false},
                  {label: "Yes", value: true}
                ],
                help: 'So woke!'
              },
              {
                label: 'Gender',
                key: 'gender',
                type: 'dropdown',
                options: [
                  { label: 'Male', value: 'male' },
                  { label: 'Female', value: 'female' },
                  { label: 'Unspecified', value: 'unspecified' },
                ],
                hideFunction: (preferences) => {
                  return !preferences.about?.enableGender;
                },
                help: 'What is your gender?',
              },
              {
                label: 'Which of the following foods do you like?',
                key: 'foods',
                type: 'checkbox',
                options: [
                  { label: 'Ice Cream', value: 'ice_cream' },
                  { label: 'Carrots', value: 'carrots' },
                  { label: 'Cake', value: 'cake' },
                  { label: 'Spinach', value: 'spinach' },
                ],
                help: 'Select one or more foods that you like.',
              },
              {
                label: 'Coolness',
                key: 'coolness',
                type: 'slider',
                min: 0,
                max: 9001,
              },
              {
                label: 'Eye Color',
                key: 'eye_color',
                type: 'color',
                format: 'hex', // can be hex, hsl or rgb
                help: 'Your eye color',
              },
              {
                label: 'Ipc button',
                key: 'resetButton',
                type: 'button',
                buttonLabel: 'Restart to apply changes',
                help: 'This button sends on a custom ipc channel',
                hideLabel: false,
              },
            ],
          },
        ],
      },
    },
    {
      id: 'notes',
      label: 'Notes',
      icon: 'folder-15',
      form: {
        groups: [
          {
            label: 'Stuff',
            fields: [
              {
                label: 'Read notes from folder',
                key: 'folder',
                type: 'directory',
                help: 'The location where your notes will be stored.',
                multiSelections: false,
                noResolveAliases: false,
                treatPackageAsDirectory: false,
                dontAddToRecent: true,
              },
              {
                label: 'Select some images',
                buttonLabel: 'Choose Files',
                key: 'images',
                type: 'file',
                help: 'List of selected images',
                filters: [
                  {
                    name: 'Joint Photographic Experts Group (JPG)',
                    extensions: ['jpg', 'jpeg', 'jpe', 'jfif', 'jfi', 'jif'],
                  },
                  {
                    name: 'Portable Network Graphics (PNG)',
                    extensions: ['png'],
                  },
                  {
                    name: 'Graphics Interchange Format (GIF)',
                    extensions: ['gif'],
                  },
                  {
                    name: 'All Images',
                    extensions: [
                      'jpg',
                      'jpeg',
                      'jpe',
                      'jfif',
                      'jfi',
                      'jif',
                      'png',
                      'gif',
                    ],
                  },
                  //{ name: 'All Files', extensions: ['*'] }
                ],
                multiSelections: true, //Allow multiple paths to be selected
                showHiddenFiles: true, //Show hidden files in dialog
                noResolveAliases: false, //(macos) Disable the automatic alias (symlink) path resolution. Selected aliases will now return the alias path instead of their target path.
                treatPackageAsDirectory: false, //(macos) Treat packages, such as .app folders, as a directory instead of a file.
                dontAddToRecent: true, //(windows) Do not add the item being opened to the recent documents list.
              },
              {
                label: 'Other Settings',
                fields: [
                  {
                    label: 'Foo or Bar?',
                    key: 'foobar',
                    type: 'radio',
                    options: [
                      { label: 'Foo', value: 'foo' },
                      { label: 'Bar', value: 'bar' },
                      { label: 'FooBar', value: 'foobar' },
                    ],
                    help: 'Foo? Bar?',
                  },
                ],
              },
              {
                heading: 'Important Message',
                content:
                  '<p>The quick brown fox jumps over the long white fence. The quick brown fox jumps over the long white fence. The quick brown fox jumps over the long white fence. The quick brown fox jumps over the long white fence.</p>',
                type: 'message',
              },
            ],
          },
        ],
      },
    },
    {
      id: 'lists',
      label: 'Lists',
      icon: 'notes',
      form: {
        groups: [
          {
            label: 'Lists',
            fields: [
              {
                label: 'Favorite foods',
                key: 'foods',
                type: 'list',
                size: 15,
                help: 'A list of your favorite foods',
                addItemValidator: /^[A-Za-z ]+$/.toString(),
                addItemLabel: 'Add favorite food',
              },
              {
                label: 'Best places to visit',
                key: 'places',
                type: 'list',
                size: 10,
                style: {
                  width: '75%',
                },
                help: 'An ordered list of nice places to visit',
                orderable: true,
              },
            ],
          },
        ],
      },
    },
    {
      id: 'space',
      label: 'Other Settings',
      icon: 'spaceship',
      form: {
        groups: [
          {
            label: 'Other Settings',
            fields: [
              {
                label: 'Foo or Bar?',
                key: 'foobar',
                type: 'radio',
                options: [
                  { label: 'Foo', value: 'foo' },
                  { label: 'Bar', value: 'bar' },
                  { label: 'FooBar', value: 'foobar' },
                ],
                help: 'Foo? Bar?',
              },
            ],
          },
        ],
      },
    },
  ],
  /**
   * These parameters on the preference window settings can be overwritten
   */
  browserWindowOpts: {
    title: 'My custom preferences title',
    width: 900,
    maxWidth: 1000,
    height: 700,
    maxHeight: 1000,
    resizable: true,
    maximizable: false,
    //...
  },
  /**
   * These parameters create an optional menu bar
   */
  menu: Menu.buildFromTemplate([
    {
      label: 'Window',
      role: 'window',
      submenu: [
        {
          label: 'Close',
          accelerator: 'CmdOrCtrl+W',
          role: 'close',
        },
      ],
    },
  ]),
  /**
   * If you want to apply your own CSS. The path should be relative to your appPath.
   */
  css: 'custom-style.css',
});
```
