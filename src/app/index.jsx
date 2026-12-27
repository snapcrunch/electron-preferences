/* Electron Renderer Process */
'use strict';

import React from 'react';
import ReactDOM from 'react-dom';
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

  onSelectSection(sectionId) {
    this.setState({
      activeSection: sectionId,
    });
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

// eslint-disable-next-line react/no-deprecated -- Tracked in #217
ReactDOM.render(<App />, document.querySelector('#window'));
