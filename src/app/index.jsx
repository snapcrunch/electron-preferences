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

class App extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      sections,
      activeSection: sections[0].id,
      preferences,
    };
    this._unsubscribeSelectSection = null;
  }

  componentDidMount() {
    if (typeof api.onSelectSection === 'function') {
      this._unsubscribeSelectSection = api.onSelectSection((sectionId) => {
        this.onSelectSection(sectionId);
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

  onSelectSection(sectionId) {
    const targetSection = this.state.sections.find(
      (section) => section.id === sectionId
    );
    if (!targetSection) {
      return;
    }

    if (typeof targetSection.hideFunction === 'function') {
      try {
        if (targetSection.hideFunction(this.state.preferences)) {
          return;
        }
      } catch (error) {
        console.error(
          `Seems like there's an error within your hideFunction for section '${sectionId}'. Please investigate: ${error?.message ?? error}`,
          error
        );
      }
    }

    this.setState({
      activeSection: sectionId,
    });
  }

  onFieldChange(key, value) {
    preferences[this.state.activeSection][key] = value;

    this.setState({
      preferences,
    });

    savePreferencesDebounced(preferences);
  }
}

// eslint-disable-next-line react/no-deprecated -- Tracked in #217
ReactDOM.render(<App />, document.querySelector('#window'));
