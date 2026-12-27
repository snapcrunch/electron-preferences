/* Electron Renderer Process */
'use strict';

import React from 'react';
import ReactDOM from 'react-dom';
import ReactModal from 'react-modal';
import _ from 'lodash';
import debounce from './utils/debounce.js';
import Sidebar from './components/sidebar';
import Main from './components/main';
import '../../scss/style.scss';

const allSections = api.getSections();
const preferences = api.getPreferences();
const config = api.getConfig();

const sections = allSections.filter((section) =>
  _.isBoolean(section.enabled) ? section.enabled : true
);

const savePreferences = (preferences) => {
  api.setPreferences(preferences);
};

const debounceDelay = !isNaN(config.debounce) && config.debounce;
const savePreferencesDebounced = debounce(
  (preferences) => savePreferences(preferences),
  debounceDelay ?? 150
);

for (const section of sections) {
  if (!preferences[section.id]) {
    preferences[section.id] = {};
  }
}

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

class App extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      sections,
      activeSection: sections[0].id,
      preferences,
      hiddenMap: getHiddenMap(preferences),
    };
    this._unsubscribeSelectSection = null;
  }

  componentDidMount() {
    if (typeof api.onSelectSection === 'function') {
      this._unsubscribeSelectSection = api.onSelectSection((sectionId) => {
        const latestHiddenMap = shouldEvaluateHideFunctions
          ? getHiddenMap(this.state.preferences)
          : this.state.hiddenMap;
        this.onSelectSection(sectionId, latestHiddenMap);
      });
    }
  }

  componentWillUnmount() {
    if (typeof this._unsubscribeSelectSection === 'function') {
      this._unsubscribeSelectSection();
      this._unsubscribeSelectSection = null;
    }
  }

  render() {
    return (
      <React.Fragment>
        <Sidebar
          {...this.state}
          onSelectSection={this.onSelectSection.bind(this)}
        />
        <Main {...this.state} onFieldChange={this.onFieldChange.bind(this)} />
      </React.Fragment>
    );
  }

  onSelectSection(sectionId, hiddenMap = this.state.hiddenMap) {
    const hasUpdatedHiddenMap = hiddenMap !== this.state.hiddenMap;
    const targetSection = this.state.sections.find(
      (section) => section.id === sectionId
    );
    if (!targetSection) {
      if (hasUpdatedHiddenMap) {
        this.setState({ hiddenMap });
      }
      return;
    }

    if (
      typeof targetSection._hideFunctionId === 'string' &&
      hiddenMap &&
      Object.prototype.hasOwnProperty.call(
        hiddenMap,
        targetSection._hideFunctionId
      )
    ) {
      if (hiddenMap[targetSection._hideFunctionId]) {
        if (hasUpdatedHiddenMap) {
          this.setState({ hiddenMap });
        }
        return;
      }
    } else if (typeof targetSection.hideFunction === 'function') {
      try {
        if (targetSection.hideFunction(this.state.preferences)) {
          if (hasUpdatedHiddenMap) {
            this.setState({ hiddenMap });
          }
          return;
        }
      } catch (error) {
        console.error(
          `Seems like there's an error within your hideFunction for section '${sectionId}'. Please investigate: ${error?.message ?? error}`,
          error
        );
      }
    }

    this.setState(
      hasUpdatedHiddenMap
        ? { activeSection: sectionId, hiddenMap }
        : { activeSection: sectionId }
    );
  }

  onFieldChange(key, value) {
    preferences[this.state.activeSection][key] = value;

    this.setState({
      preferences,
      hiddenMap: getHiddenMap(preferences),
    });

    savePreferencesDebounced(preferences);
  }
}

// Hides the page from screen readers while a field has its modal open
ReactModal.setAppElement('#window');

// eslint-disable-next-line react/no-deprecated -- Tracked in #217
ReactDOM.render(<App />, document.querySelector('#window'));
