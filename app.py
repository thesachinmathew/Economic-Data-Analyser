from flask import Flask, render_template, request, jsonify
import pandas as pd
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
import os
from werkzeug.utils import secure_filename

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

data_store = {'df': None, 'filename': None}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    filename = secure_filename(file.filename)
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)
    
    try:
        if filename.endswith('.csv'):
            df = pd.read_csv(filepath)
        else:
            df = pd.read_excel(filepath)
        
        data_store['df'] = df
        data_store['filename'] = filename
        
        columns = df.columns.tolist()
        countries = []
        indicators = []
        
        if 'Country' in columns:
            countries = df['Country'].unique().tolist()
        if 'Year' in columns:
            years = sorted(df['Year'].unique().tolist())
        
        numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
        indicators = [col for col in numeric_cols if col not in ['Year']]
        
        return jsonify({
            'success': True,
            'columns': columns,
            'countries': countries,
            'indicators': indicators,
            'rows': len(df)
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/eda', methods=['POST'])
def perform_eda():
    if data_store['df'] is None:
        return jsonify({'error': 'No data loaded'}), 400
    
    df = data_store['df']
    numeric_df = df.select_dtypes(include=[np.number])
    
    summary = {
        'describe': numeric_df.describe().to_dict(),
        'correlation': numeric_df.corr().to_dict(),
        'missing': df.isnull().sum().to_dict(),
        'dtypes': {col: str(dtype) for col, dtype in df.dtypes.items()}
    }
    
    return jsonify(summary)

@app.route('/forecast', methods=['POST'])
def forecast():
    if data_store['df'] is None:
        return jsonify({'error': 'No data loaded'}), 400
    
    data = request.json
    country = data.get('country')
    indicator = data.get('indicator')
    years_ahead = data.get('years', 5)
    
    df = data_store['df']
    
    if country:
        df_filtered = df[df['Country'] == country].copy()
    else:
        df_filtered = df.copy()
    
    if 'Year' not in df_filtered.columns or indicator not in df_filtered.columns:
        return jsonify({'error': 'Invalid columns'}), 400
    
    df_filtered = df_filtered[['Year', indicator]].dropna()
    df_filtered = df_filtered.sort_values('Year')
    
    X = df_filtered['Year'].values.reshape(-1, 1)
    y = df_filtered[indicator].values
    
    model = LinearRegression()
    model.fit(X, y)
    
    last_year = int(df_filtered['Year'].max())
    future_years = np.array(range(last_year + 1, last_year + years_ahead + 1)).reshape(-1, 1)
    predictions = model.predict(future_years)
    
    historical_pred = model.predict(X)
    
    result = {
        'historical': {
            'years': df_filtered['Year'].tolist(),
            'actual': y.tolist(),
            'predicted': historical_pred.tolist()
        },
        'forecast': {
            'years': future_years.flatten().tolist(),
            'predicted': predictions.tolist()
        },
        'metrics': {
            'r2': float(model.score(X, y)),
            'coefficient': float(model.coef_[0]),
            'intercept': float(model.intercept_)
        }
    }
    
    return jsonify(result)

@app.route('/compare', methods=['POST'])
def compare():
    if data_store['df'] is None:
        return jsonify({'error': 'No data loaded'}), 400
    
    data = request.json
    countries = data.get('countries', [])
    indicator = data.get('indicator')
    
    df = data_store['df']
    
    if not countries or not indicator:
        return jsonify({'error': 'Missing parameters'}), 400
    
    result = {}
    
    for country in countries:
        df_country = df[df['Country'] == country][['Year', indicator]].dropna()
        df_country = df_country.sort_values('Year')
        
        result[country] = {
            'years': df_country['Year'].tolist(),
            'values': df_country[indicator].tolist()
        }
    
    return jsonify(result)

@app.route('/indicators_compare', methods=['POST'])
def indicators_compare():
    if data_store['df'] is None:
        return jsonify({'error': 'No data loaded'}), 400
    
    data = request.json
    country = data.get('country')
    indicators = data.get('indicators', [])
    
    df = data_store['df']
    
    if country:
        df_filtered = df[df['Country'] == country].copy()
    else:
        df_filtered = df.copy()
    
    result = {}
    
    for indicator in indicators:
        if indicator in df_filtered.columns:
            df_ind = df_filtered[['Year', indicator]].dropna()
            df_ind = df_ind.sort_values('Year')
            
            result[indicator] = {
                'years': df_ind['Year'].tolist(),
                'values': df_ind[indicator].tolist()
            }
    
    return jsonify(result)

if __name__ == '__main__':
    app.run(debug=True, port=5000)