'use strict';

import React from 'react';
import PropTypes from 'prop-types';
import DOMPurify from 'dompurify';

const SANITIZE_OPTIONS = {
  FORBID_TAGS: ['style', 'form'],
};

class MessageField extends React.Component {
  render() {
    if (!this.heading && !this.content) {
      return null;
    }

    return (
      <div className={`field field-message key-${this.field.key}`}>
        {this.heading && <div className="field-heading">{this.heading}</div>}
        <div
          className="field-content"
          dangerouslySetInnerHTML={this.getContent()}
        />
      </div>
    );
  }

  get field() {
    return this.props.field;
  }

  get content() {
    return this.field.content;
  }

  get heading() {
    return this.field.heading;
  }

  getContent() {
    const rawContent = this.content == null ? '' : String(this.content);

    return {
      __html: DOMPurify.sanitize(rawContent, SANITIZE_OPTIONS),
    };
  }
}

MessageField.propTypes = {
  field: PropTypes.object,
};

export default MessageField;
