import React from 'react';
import PropTypes from 'prop-types';

class ButtonField extends React.Component {
  render() {
    const choose = () => {
      api.sendButtonClick(this.key);
    };

    const btLabel = this.buttonLabel ? this.buttonLabel : 'Click Here';

    return (
      <div className={`field field-button key-${this.key}`}>
        {!this.hideLabel && <div className="field-label">{this.label}</div>}
        <button className="bt" onClick={choose}>
          {btLabel}
        </button>
        {this.help && <span className="help">{this.help}</span>}
      </div>
    );
  }

  get field() {
    return this.props.field;
  }

  get label() {
    return this.field.label;
  }

  get type() {
    return this.field.type;
  }

  get help() {
    return this.field.help;
  }

  get buttonLabel() {
    return this.field.buttonLabel;
  }

  get key() {
    return this.field.key;
  }

  get hideLabel() {
    // The string 'true' used to be the only value that worked
    return this.field.hideLabel === true || this.field.hideLabel === 'true';
  }
}

ButtonField.propTypes = {
  field: PropTypes.object,
};

export default ButtonField;
