// Gives the Share Extension its own PrivacyInfo.xcprivacy.
//
// An app extension is a separate binary, so Apple wants a privacy manifest for
// it in addition to the main app's. expo-share-extension builds the extension's
// Xcode target but doesn't generate one, and ios.privacyManifests in app.json
// only reaches the main app. This plugin writes the file into the extension's
// folder and adds it to the extension target's Copy Bundle Resources, so
// `expo prebuild` regenerates it every time and nothing in ios/ is hand-edited.
//
// What the extension itself does: expo-share-extension's native module deletes
// stale files in the App Group container's `sharedData` folder by comparing
// their creation dates. That is FileTimestamp, reason C617.1 ("file inside the
// app's own container or app group container"). It collects no data, tracks
// nothing, and has no tracking domains.
//
// ORDER MATTERS in app.json: this plugin must be listed BEFORE
// "expo-share-extension". Expo runs the last-listed plugin's mod first, so
// listing it before means it runs after the extension target exists. If the
// target isn't found the plugin throws rather than silently skipping.

const fs = require('fs');
const path = require('path');
const { IOSConfig, withXcodeProject } = require('expo/config-plugins');
const plist = require('@expo/plist').default;
const PbxFile = require('xcode/lib/pbxFile');

const MANIFEST_FILE = 'PrivacyInfo.xcprivacy';

const PRIVACY_MANIFEST = {
  NSPrivacyTracking: false,
  NSPrivacyTrackingDomains: [],
  NSPrivacyCollectedDataTypes: [],
  NSPrivacyAccessedAPITypes: [
    {
      NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
      NSPrivacyAccessedAPITypeReasons: ['C617.1'],
    },
  ],
};

// Same derivation expo-share-extension uses for its target name.
const shareExtensionTargetName = (config) =>
  `${IOSConfig.XcodeUtils.sanitizedName(config.name)}ShareExtension`;

module.exports = function withShareExtensionPrivacyManifest(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const targetName = shareExtensionTargetName(config);

    const target = project.pbxTargetByName(targetName);
    if (!target) {
      throw new Error(
        `[withShareExtensionPrivacyManifest] Target "${targetName}" not found. ` +
          'List this plugin before "expo-share-extension" in app.json so it runs after the extension target is created.',
      );
    }
    const targetUuid = project.findTargetKey(targetName);

    // 1. The file itself, next to the extension's other sources.
    const targetDir = path.join(config.modRequest.platformProjectRoot, targetName);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, MANIFEST_FILE), plist.build(PRIVACY_MANIFEST));

    // 2. A file reference in the extension's group and a Copy Bundle Resources
    //    entry on the extension target (not the app target). Done with the
    //    lower-level `xcode` calls because its helpers don't fit here:
    //    addResourceFile() assumes a top-level "Resources" group (an Expo
    //    project has none), and the build-phase lookups match phases by their
    //    comment, which expo-share-extension sets to "Embed Foundation
    //    Extensions" on the extension's resources phase, so they would land on
    //    the app target's phase instead.
    const resourcesSection = project.hash.project.objects.PBXResourcesBuildPhase;
    const resourcesPhase = target.buildPhases
      .map((phase) => resourcesSection[phase.value])
      .find(Boolean);
    if (!resourcesPhase) {
      throw new Error(`[withShareExtensionPrivacyManifest] No resources build phase on "${targetName}".`);
    }

    const alreadyAdded = resourcesPhase.files.some((f) => String(f.comment).includes(MANIFEST_FILE));
    if (!alreadyAdded) {
      const groupKey = project.findPBXGroupKey({ name: targetName });
      if (!groupKey) {
        throw new Error(`[withShareExtensionPrivacyManifest] Group "${targetName}" not found.`);
      }
      // The group is rooted at the extension's folder, so the path is the bare file name.
      const file = new PbxFile(MANIFEST_FILE, { lastKnownFileType: 'text.xml' });
      file.group = 'Resources';
      file.uuid = project.generateUuid();
      file.fileRef = project.generateUuid();
      project.addToPbxBuildFileSection(file); // PBXBuildFile
      project.addToPbxFileReferenceSection(file); // PBXFileReference
      project.addToPbxGroup(file, groupKey); // the extension's group
      resourcesPhase.files.push({ value: file.uuid, comment: `${MANIFEST_FILE} in Resources` });
    }

    return config;
  });
};
