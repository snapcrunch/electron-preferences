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
const initialPreferences = api.getPreferences();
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
    const sectionPrefs = normalized[section.id];
    normalized[section.id] = _.isPlainObject(sectionPrefs)
      ? { ...sectionPrefs }
      : {};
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
      initialPreferences,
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
    this._hasPendingSave = false;
    this._lastSentPreferences = null;
    this._isUnmounted = false;

    this._savePreferencesDebounced = debounce((prefsToSave) => {
      this._hasPendingSave = false;
      this._lastSentPreferences = _.cloneDeep(prefsToSave);
      api.setPreferences(prefsToSave);
    }, getDebounceDelay(config.debounce));

    this.onSelectSection = this.onSelectSection.bind(this);
    this.onFieldChange = this.onFieldChange.bind(this);
    this.onPreferencesUpdated = this.onPreferencesUpdated.bind(this);
  }

  componentDidMount() {
    this._isUnmounted = false;

    if (typeof api.onSelectSection === 'function') {
      this._unsubscribeSelectSection = api.onSelectSection((sectionId) => {
        if (shouldEvaluateHideFunctions) {
          const latestHiddenMap = getHiddenMap(this.state.preferences);
          this.onSelectSection(sectionId, latestHiddenMap);
        } else {
          this.onSelectSection(sectionId);
        }
      });
    }

    if (typeof api.onPreferencesUpdated === 'function') {
      this._unsubscribePreferencesUpdated = api.onPreferencesUpdated(
        this.onPreferencesUpdated
      );
    }
  }

  componentWillUnmount() {
    this._isUnmounted = true;

    if (typeof this._unsubscribeSelectSection === 'function') {
      this._unsubscribeSelectSection();
      this._unsubscribeSelectSection = null;
    }

    if (typeof this._unsubscribePreferencesUpdated === 'function') {
      this._unsubscribePreferencesUpdated();
      this._unsubscribePreferencesUpdated = null;
    }

    this._hasPendingSave = false;
    this._lastSentPreferences = null;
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

  onSelectSection(sectionId, updatedHiddenMap) {
    this.setState((prevState) => {
      const nextHiddenMap = updatedHiddenMap ?? prevState.hiddenMap;
      const hasUpdatedHiddenMap = nextHiddenMap !== prevState.hiddenMap;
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
    const normalizedIncoming = normalizePreferences(
      updatedPreferences,
      sections
    );

    if (
      this._lastSentPreferences !== null &&
      _.isEqual(normalizedIncoming, this._lastSentPreferences)
    ) {
      this._lastSentPreferences = null;
      if (this._hasPendingSave) {
        return;
      }
    } else {
      this._savePreferencesDebounced({ abort: true });
      this._hasPendingSave = false;
      this._lastSentPreferences = null;
    }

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

  onFieldChange(key, value) {
    let nextPreferencesToSave = null;

    this.setState(
      (prevState) => {
        const activeSection = prevState.activeSection;
        if (!activeSection) {
          return null;
        }

        const nextPreferences = {
          ...prevState.preferences,
          [activeSection]: {
            ...(prevState.preferences[activeSection] || {}),
            [key]: value,
          },
        };
        const nextHiddenMap = getHiddenMap(nextPreferences);
        const nextActiveSection = resolveActiveSection(
          prevState.sections,
          activeSection,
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
        if (!this._isUnmounted && nextPreferencesToSave !== null) {
          this._hasPendingSave = true;
          this._savePreferencesDebounced(nextPreferencesToSave);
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
