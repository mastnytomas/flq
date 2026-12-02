from flask import Blueprint

def register_blueprints(app):
    """Registruj všechny route blueprinty"""
    from .teams import teams_bp
    from .data import data_bp
    from .games import games_bp
    from .quiz import quiz_bp
    from .party import party_bp

    app.register_blueprint(teams_bp)
    app.register_blueprint(data_bp)
    app.register_blueprint(games_bp)
    app.register_blueprint(quiz_bp)
    app.register_blueprint(party_bp)
