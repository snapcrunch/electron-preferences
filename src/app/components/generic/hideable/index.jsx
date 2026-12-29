'use strict';

import React from 'react';
import PropTypes from 'prop-types';

export function isFieldHidden(field, allPreferences, hiddenMap) {
  if (
    typeof field?._hideFunctionId === 'string' &&
    hiddenMap &&
    Object.prototype.hasOwnProperty.call(hiddenMap, field._hideFunctionId)
  ) {
    return Boolean(hiddenMap[field._hideFunctionId]);
  }

  try {
    return (
      typeof field?.hideFunction === 'function' &&
      Boolean(field.hideFunction(allPreferences))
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

class HideableComponent extends React.Component {
  render() {
    const { isHidden } = this;

    if (isHidden) return null;

    return this.props.children;
  }

  get field() {
    return this.props.field;
  }

  get isHidden() {
    const { allPreferences, hiddenMap } = this.props;
    return isFieldHidden(this.field, allPreferences, hiddenMap);
  }
}

HideableComponent.propTypes = {
  children: PropTypes.node,
  field: PropTypes.object,
  allPreferences: PropTypes.object,
  hiddenMap: PropTypes.object,
};

export default HideableComponent;
