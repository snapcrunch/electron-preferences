'use strict';

import React from 'react';
import PropTypes from 'prop-types';

class HideableComponent extends React.Component {
  render() {
    const { isHidden } = this;

    if (isHidden) return null;

    // eslint-disable-next-line react/prop-types -- Tracked in #229
    return this.props.children;
  }

  get field() {
    return this.props.field;
  }

  get isHidden() {
    const { allPreferences, hiddenMap } = this.props;
    if (
      typeof this.field?._hideFunctionId === 'string' &&
      hiddenMap &&
      Object.prototype.hasOwnProperty.call(
        hiddenMap,
        this.field._hideFunctionId
      )
    ) {
      return Boolean(hiddenMap[this.field._hideFunctionId]);
    }

    try {
      return (
        typeof this.field.hideFunction !== 'undefined' &&
        typeof this.field.hideFunction === 'function' &&
        this.field.hideFunction(allPreferences)
      );
    } catch (e) {
      console.error(
        "Seems like there's an error within your hideFunction. Please investigate: " +
          e.message,
        e
      );
      console.error('These were the current preferences: ', allPreferences);
    }

    return false;
  }
}

HideableComponent.propTypes = {
  field: PropTypes.object,
  allPreferences: PropTypes.object,
  hiddenMap: PropTypes.object,
};

export default HideableComponent;
