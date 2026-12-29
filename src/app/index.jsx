/* Electron Renderer Process */
'use strict';

import React from 'react';
import { createRoot } from 'react-dom/client';
import ReactModal from 'react-modal';
import _ from 'lodash';
import debounce from './utils/debounce.js';
import Sidebar from './components/sidebar';
import Main from './components/main';
import { isFieldHidden } from './components/generic/hideable';
import '../../scss/style.scss';

const allSections = api.getSections();
const config = api.getConfig() || {};

const sections = Array.isArray(allSections)
  ? allSections.filter((section) =>
      _.isBoolean(section.enabled) ? section.enabled : true
    )
  : [];

const getDebounceDelay = (debounceValue) => {
  if (
    typeof debounceValue === 'number' &&
    Number.isFinite(debounceValue) &&
    debounceValue >= 0
  ) {
    return debounceValue;
  }

  return 150;
};

const normalizePreferences = (rawPreferences, enabledSections) => {
  const normalized = _.isPlainObject(rawPreferences)
    ? { ...rawPreferences }
    : {};

  for (const section of enabledSections) {
    const sectionPrefs = Object.prototype.hasOwnProperty.call(
      normalized,
      section.id
    )
      ? normalized[section.id]
      : undefined;
    Object.defineProperty(normalized, section.id, {
      value: _.isPlainObject(sectionPrefs) ? { ...sectionPrefs } : {},
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }

  return normalized;
};

const hasMainHideFunctions = (sectionList) =>
  Array.isArray(sectionList) &&
  sectionList.some(
    (section) =>
      typeof section?._hideFunctionId === 'string' ||
      (Array.isArray(section?.form?.groups) &&
        section.form.groups.some(
          (group) =>
            typeof group?._hideFunctionId === 'string' ||
            (Array.isArray(group?.fields) &&
              group.fields.some(
                (field) => typeof field?._hideFunctionId === 'string'
              ))
        ))
  );

const shouldEvaluateHideFunctions =
  typeof api.evaluateHideFunctions === 'function' &&
  hasMainHideFunctions(sections);

const getHiddenMap = (currentPreferences) =>
  shouldEvaluateHideFunctions
    ? api.evaluateHideFunctions(currentPreferences) || {}
    : {};

const getFirstVisibleSectionId = (
  sectionList,
  currentPreferences,
  currentHiddenMap
) => {
  if (!Array.isArray(sectionList)) {
    return null;
  }

  const firstVisible = sectionList.find(
    (section) => !isFieldHidden(section, currentPreferences, currentHiddenMap)
  );

  return firstVisible ? firstVisible.id : null;
};

const resolveActiveSection = (
  sectionList,
  currentActiveSection,
  currentPreferences,
  currentHiddenMap
) => {
  if (!Array.isArray(sectionList) || sectionList.length === 0) {
    return null;
  }

  if (currentActiveSection) {
    const currentSection = sectionList.find(
      (section) => section.id === currentActiveSection
    );
    if (
      currentSection &&
      !isFieldHidden(currentSection, currentPreferences, currentHiddenMap)
    ) {
      return currentSection.id;
    }
  }

  return getFirstVisibleSectionId(
    sectionList,
    currentPreferences,
    currentHiddenMap
  );
};

class App extends React.Component {
  constructor(props) {
    super(props);

    const normalizedPreferences = normalizePreferences(
      api.getPreferences(),
      sections
    );
    const initialHiddenMap = getHiddenMap(normalizedPreferences);
    const initialActiveSection = getFirstVisibleSectionId(
      sections,
      normalizedPreferences,
      initialHiddenMap
    );

    this.state = {
      sections,
      activeSection: initialActiveSection,
      preferences: normalizedPreferences,
      hiddenMap: initialHiddenMap,
    };

    this._unsubscribeSelectSection = null;
    this._unsubscribePreferencesUpdated = null;
    this._isSubscribedToPreferencesUpdated = false;
    this._inFlightSaves = [];
    this._externalUpdateGeneration = 0;
    this._isUnmounted = false;

    this._savePreferencesDebounced = debounce(({ preferences }) => {
      if (this._isUnmounted) {
        return;
      }

      let snapshot = null;
      if (this._isSubscribedToPreferencesUpdated) {
        snapshot = _.cloneDeep(preferences);
        this._inFlightSaves.push(snapshot);
      }

      try {
        api.setPreferences(preferences);
      } catch (error) {
        if (snapshot !== null) {
          const index = this._inFlightSaves.lastIndexOf(snapshot);
          if (index !== -1) {
            this._inFlightSaves.splice(index, 1);
          }
        }
        throw error;
      }
    }, getDebounceDelay(config.debounce));

    this.onSelectSection = this.onSelectSection.bind(this);
    this.onFieldChange = this.onFieldChange.bind(this);
    this.onPreferencesUpdated = this.onPreferencesUpdated.bind(this);
  }

  componentDidMount() {
    this._isUnmounted = false;

    const generationBeforeSubscribe = this._externalUpdateGeneration;

    if (typeof api.onPreferencesUpdated === 'function') {
      this._unsubscribePreferencesUpdated = api.onPreferencesUpdated(
        this.onPreferencesUpdated
      );
      this._isSubscribedToPreferencesUpdated = true;
    }

    if (
      !this._isUnmounted &&
      this._externalUpdateGeneration === generationBeforeSubscribe
    ) {
      const latestPreferences = normalizePreferences(
        api.getPreferences(),
        sections
      );

      this.setState((prevState) => {
        if (_.isEqual(latestPreferences, prevState.preferences)) {
          return null;
        }

        const nextHiddenMap = getHiddenMap(latestPreferences);

        return {
          preferences: latestPreferences,
          hiddenMap: nextHiddenMap,
          activeSection: resolveActiveSection(
            prevState.sections,
            prevState.activeSection,
            latestPreferences,
            nextHiddenMap
          ),
        };
      });
    }

    if (typeof api.onSelectSection === 'function') {
      this._unsubscribeSelectSection = api.onSelectSection((sectionId) => {
        if (this._isUnmounted) {
          return;
        }

        this.onSelectSection(sectionId, {
          refreshHiddenMap: shouldEvaluateHideFunctions,
        });
      });
    }
  }

  componentWillUnmount() {
    this._isUnmounted = true;
    this._isSubscribedToPreferencesUpdated = false;

    if (typeof this._unsubscribeSelectSection === 'function') {
      this._unsubscribeSelectSection();
      this._unsubscribeSelectSection = null;
    }

    if (typeof this._unsubscribePreferencesUpdated === 'function') {
      this._unsubscribePreferencesUpdated();
      this._unsubscribePreferencesUpdated = null;
    }

    this._inFlightSaves = [];
    this._savePreferencesDebounced({ abort: true });
  }

  render() {
    return (
      <React.Fragment>
        <Sidebar {...this.state} onSelectSection={this.onSelectSection} />
        <Main {...this.state} onFieldChange={this.onFieldChange} />
      </React.Fragment>
    );
  }

  onSelectSection(sectionId, { refreshHiddenMap = false } = {}) {
    this.setState((prevState) => {
      const nextHiddenMap = refreshHiddenMap
        ? getHiddenMap(prevState.preferences)
        : prevState.hiddenMap;
      const hasUpdatedHiddenMap =
        refreshHiddenMap && !_.isEqual(nextHiddenMap, prevState.hiddenMap);
      const targetSection = prevState.sections.find(
        (section) => section.id === sectionId
      );

      if (
        !targetSection ||
        isFieldHidden(targetSection, prevState.preferences, nextHiddenMap)
      ) {
        if (!hasUpdatedHiddenMap) {
          return null;
        }

        return {
          hiddenMap: nextHiddenMap,
          activeSection: resolveActiveSection(
            prevState.sections,
            prevState.activeSection,
            prevState.preferences,
            nextHiddenMap
          ),
        };
      }

      if (hasUpdatedHiddenMap) {
        return {
          activeSection: sectionId,
          hiddenMap: nextHiddenMap,
        };
      }

      return prevState.activeSection === sectionId
        ? null
        : { activeSection: sectionId };
    });
  }

  onPreferencesUpdated(updatedPreferences) {
    if (this._isUnmounted) {
      return;
    }

    const normalizedIncoming = normalizePreferences(
      updatedPreferences,
      sections
    );

    if (
      this._inFlightSaves.length > 0 &&
      _.isEqual(normalizedIncoming, this._inFlightSaves[0])
    ) {
      this._inFlightSaves.shift();
      return;
    }

    this._externalUpdateGeneration += 1;
    this._savePreferencesDebounced({ abort: true });
    this._inFlightSaves = [];

    const nextHiddenMap = getHiddenMap(normalizedIncoming);

    this.setState((prevState) => ({
      preferences: normalizedIncoming,
      hiddenMap: nextHiddenMap,
      activeSection: resolveActiveSection(
        prevState.sections,
        prevState.activeSection,
        normalizedIncoming,
        nextHiddenMap
      ),
    }));
  }

  onFieldChange(key, value, sectionId) {
    const generation = this._externalUpdateGeneration;
    let nextPreferencesToSave = null;

    this.setState(
      (prevState) => {
        nextPreferencesToSave = null;

        const targetSection = sectionId ?? prevState.activeSection;
        if (
          !targetSection ||
          !prevState.sections.some((section) => section.id === targetSection)
        ) {
          return null;
        }

        const currentSectionPrefs = Object.prototype.hasOwnProperty.call(
          prevState.preferences,
          targetSection
        )
          ? prevState.preferences[targetSection]
          : undefined;
        const safeCurrentSectionPrefs = _.isPlainObject(currentSectionPrefs)
          ? currentSectionPrefs
          : {};

        const nextPreferences = {
          ...prevState.preferences,
          [targetSection]: {
            ...safeCurrentSectionPrefs,
            [key]: value,
          },
        };
        const nextHiddenMap = getHiddenMap(nextPreferences);
        const nextActiveSection = resolveActiveSection(
          prevState.sections,
          prevState.activeSection,
          nextPreferences,
          nextHiddenMap
        );

        nextPreferencesToSave = nextPreferences;

        return {
          preferences: nextPreferences,
          hiddenMap: nextHiddenMap,
          activeSection: nextActiveSection,
        };
      },
      () => {
        if (
          !this._isUnmounted &&
          this._externalUpdateGeneration === generation &&
          nextPreferencesToSave !== null
        ) {
          this._savePreferencesDebounced({
            preferences: nextPreferencesToSave,
          });
        }
      }
    );
  }
}

const appElement = document.querySelector('#window');
if (appElement) {
  ReactModal.setAppElement(appElement);
}

export const root = appElement ? createRoot(appElement) : null;
if (root) {
  root.render(<App />);
}

export { App };
