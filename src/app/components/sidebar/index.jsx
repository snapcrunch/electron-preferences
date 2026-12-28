'use strict';

import React from 'react';
import PropTypes from 'prop-types';
import HideableComponent, { isFieldHidden } from '../generic/hideable';

class Sidebar extends React.Component {
  constructor(props) {
    super(props);
    this.tabRefs = new Map();
    this.onTablistKeyDown = this.onTablistKeyDown.bind(this);
  }

  render() {
    const { preferences, activeSection } = this;
    const { hiddenMap } = this.props;
    const visibleSectionIds = (this.sections || [])
      .filter((section) => !isFieldHidden(section, preferences, hiddenMap))
      .map((section) => section.id);
    const tabStopSectionId = visibleSectionIds.includes(activeSection)
      ? activeSection
      : visibleSectionIds[0];

    const sections = this.sections.map((section) => {
      const isActive = activeSection === section.id;
      const isTabStop = tabStopSectionId === section.id;
      let className = 'sidebar-section';
      if (isActive) {
        className += ' active';
      }

      const style = {
        mask: `url("svg/${section.icon}.svg") no-repeat center / contain`,
        WebkitMask: `url("svg/${section.icon}.svg") no-repeat center / contain`,
      };

      return (
        <HideableComponent
          key={section.id}
          allPreferences={preferences}
          field={section}
          hiddenMap={hiddenMap}
        >
          <li
            ref={(el) => {
              if (el) {
                this.tabRefs.set(section.id, el);
              } else {
                this.tabRefs.delete(section.id);
              }
            }}
            className={className}
            role="tab"
            id={`tab-${section.id}`}
            aria-selected={isActive}
            aria-controls={`tabpanel-${section.id}`}
            tabIndex={isTabStop ? 0 : -1}
            aria-label={section.label}
            onClick={this.selectSection.bind(this, section.id)}
          >
            <div className="section-icon" style={style} />
            <span className="section-label">{section.label}</span>
          </li>
        </HideableComponent>
      );
    });

    return (
      <ul
        className="sidebar"
        role="tablist"
        aria-label="Side bar"
        onKeyDown={this.onTablistKeyDown}
      >
        {sections}
      </ul>
    );
  }

  get preferences() {
    return this.props.preferences;
  }

  get sections() {
    return this.props.sections;
  }

  get activeSection() {
    return this.props.activeSection;
  }

  get onSelectSection() {
    return this.props.onSelectSection;
  }

  selectSection(sectionId) {
    if (typeof this.onSelectSection === 'function') {
      this.onSelectSection(sectionId);
    }
  }

  onTablistKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) {
      return;
    }

    let tabIncrement = 0;
    if (
      e.key === 'ArrowDown' ||
      e.key === 'ArrowRight' ||
      e.keyCode === 40 ||
      e.keyCode === 39
    ) {
      tabIncrement = 1;
    } else if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowUp' ||
      e.keyCode === 37 ||
      e.keyCode === 38
    ) {
      tabIncrement = -1;
    }

    if (tabIncrement === 0) {
      return;
    }

    e.preventDefault();

    if (e.repeat) {
      return;
    }

    const { activeSection, sections, preferences } = this;
    const { hiddenMap } = this.props;
    const visibleSectionIds = (sections || [])
      .filter((section) => !isFieldHidden(section, preferences, hiddenMap))
      .map((section) => section.id);

    const count = visibleSectionIds.length;
    if (count === 0) {
      return;
    }

    const index = visibleSectionIds.indexOf(activeSection);
    let nextIndex;
    if (index === -1) {
      nextIndex = tabIncrement > 0 ? 0 : count - 1;
    } else {
      nextIndex = (index + tabIncrement + count) % count;
    }

    const nextSectionId = visibleSectionIds[nextIndex];
    if (nextSectionId !== activeSection) {
      this.selectSection(nextSectionId);
    }

    const tabElement = this.tabRefs.get(nextSectionId);
    if (tabElement && typeof tabElement.focus === 'function') {
      tabElement.focus();
    }
  }
}

Sidebar.propTypes = {
  sections: PropTypes.array,
  activeSection: PropTypes.string,
  onSelectSection: PropTypes.func,
  preferences: PropTypes.object,
  hiddenMap: PropTypes.object,
};

export default Sidebar;
