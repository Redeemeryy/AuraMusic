module.exports = {
      darkMode: "class",
      theme: {
        extend: {
          colors: {
            "primary": "rgb(var(--primary-rgb) / <alpha-value>)",
            "primary-container": "rgb(var(--primary-container-rgb) / <alpha-value>)",
            "on-primary": "rgb(var(--on-primary-rgb) / <alpha-value>)",
            "secondary": "rgb(var(--secondary-rgb) / <alpha-value>)",
            "secondary-container": "rgb(var(--secondary-container-rgb) / <alpha-value>)",
            "tertiary": "rgb(var(--tertiary-rgb) / <alpha-value>)",
            "tertiary-container": "rgb(var(--tertiary-container-rgb) / <alpha-value>)",
            "surface": "rgb(var(--surface-rgb) / <alpha-value>)",
            "surface-container-lowest": "rgb(var(--surface-container-lowest-rgb) / <alpha-value>)",
            "surface-container-low": "rgb(var(--surface-container-low-rgb) / <alpha-value>)",
            "surface-container": "rgb(var(--surface-container-rgb) / <alpha-value>)",
            "surface-container-high": "rgb(var(--surface-container-high-rgb) / <alpha-value>)",
            "on-surface": "rgb(var(--on-surface-rgb) / <alpha-value>)",
            "on-surface-variant": "rgb(var(--on-surface-variant-rgb) / <alpha-value>)",
            "outline": "rgb(var(--outline-rgb) / <alpha-value>)",
            "outline-variant": "rgb(var(--outline-variant-rgb) / <alpha-value>)"
          }
        }
      }
    };
module.exports.content = ['./app/src/main/assets/web/*.{html,js}'];
module.exports.theme.extend.spacing = { 'safe': '0px' };
module.exports.theme.extend.boxShadow = {...module.exports.theme.extend.boxShadow, 'xs': '0 1px 2px rgb(0 0 0 / .04)', '2xs': '0 1px 1px rgb(0 0 0 / .02)'};
module.exports.theme.extend.backdropBlur = { 'xs': '2px' };
module.exports.safelist = ['bg-primary','text-white','bg-primary/10','text-primary'];
